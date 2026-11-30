"""Read public SFU menus and compare them with the original research captures.

Run from the repository root. Original captures, reports and app data are untouched.
Fresh responses are cached under .dev; --offline rebuilds the report from that cache.
"""
import argparse
import csv
import hashlib
import json
import re
import time
import urllib.request
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OLD = ROOT / '.dev/artifacts/nutrition-extraction'
API = 'https://apiv4.dineoncampus.ca/locations/63fd054f92d6b41e84b6c30e'
BASE = 'https://www.dineoncampus.ca/SFU/whats-on-the-menu/dining-commons'
MEALS = ('breakfast', 'lunch', 'dinner')


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def norm(value):
    return re.sub(r'\s+', ' ', str(value or '')).strip().casefold()


def signature(item):
    # Same nutrition identity used by the previous extraction and app builder.
    fields = {k: item.get(k) for k in ('name', 'portion', 'calories', 'ingredients', 'mrnFull', 'customAllergens')}
    fields['nutrients'] = sorted([{k: n.get(k) for k in ('name', 'value', 'uom')}
                                for n in item.get('nutrients', [])], key=lambda n: n['name'])
    return hashlib.sha256(json.dumps(fields, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:16]


def inventory(day):
    result = {}
    for station in (day.get('menu') or {}).get('period', {}).get('categories', []):
        for item in station.get('items', []):
            identity = (norm(station['name']), norm(item['name']), norm(item.get('portion')))
            filters = sorted({f['name'] for f in item.get('filters', [])})
            key = (*identity, signature(item), json.dumps(filters, ensure_ascii=False))
            result[key] = {'station': station['name'], **item}
    return result


def differences(before, after):
    def describe(key, rows):
        item = rows[key]
        return {'station': item['station'], 'name': item['name'], 'portion': item.get('portion'),
                'calories': item.get('calories'), 'variant_id': key[3], 'filters': json.loads(key[4])}
    return {'removed': [describe(k, before) for k in sorted(before.keys() - after.keys())],
            'added': [describe(k, after) for k in sorted(after.keys() - before.keys())]}


def get_json(url):
    for attempt in range(3):
        try:
            request = urllib.request.Request(url, headers={'User-Agent': 'SFU-menu-research/1.0'})
            with urllib.request.urlopen(request, timeout=45) as response:
                return json.load(response)
        except Exception:
            if attempt == 2:
                raise
            time.sleep(attempt + 1)


def fetch_day(day, cache, offline):
    target = cache / f'{day}.json'
    if offline:
        return read(target)
    periods = get_json(f'{API}/periods/?date={day}')
    assert periods.get('date') == day, f'Unexpected periods date: {day}'
    assert isinstance(periods.get('periods'), list), f'Invalid periods: {day}'
    results = []
    for meal in MEALS:
        choices = [p for p in periods['periods'] if p['name'].lower() == meal]
        assert len(choices) <= 1, (day, meal, 'Duplicate meal periods')
        url = f"{API}/menu?date={day}&period={choices[0]['id']}&locale=en" if choices else None
        menu = get_json(url) if url else None
        if menu is not None:
            assert menu.get('date') == day, (day, meal, 'Unexpected menu date')
            assert norm(menu.get('period', {}).get('name')) == meal, (day, meal, 'Unexpected meal')
        results.append({'date': day, 'meal': meal, 'menu': menu, 'api_url': url,
                        'source_url': f'{BASE}/{day}/{meal}',
                        'checked_at': datetime.now(timezone.utc).isoformat()})
    write(target, results)
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--through', required=True, type=date.fromisoformat)
    parser.add_argument('--offline', action='store_true')
    args = parser.parse_args()
    start = date(2026, 9, 26)
    assert args.through >= date(2026, 11, 22)
    out = ROOT / 'reports' / 'dining-commons' / f'sfu-menu-recheck-through-{args.through}'
    cache = ROOT / '.dev/artifacts' / f'menu-recheck-{args.through}'
    out.mkdir(parents=True, exist_ok=True)
    cache.mkdir(parents=True, exist_ok=True)
    old_days = {}
    old_names = defaultdict(set)
    old_variants = set()
    old_items = {}
    old_stats = defaultdict(lambda: {'published_days': 0, 'names': set(), 'variants': set(), 'occurrences': 0})
    for filename in ('daily-source.json', 'earlier-two-weeks-source.json', 'main-meals-source.json'):
        for day in read(OLD / filename):
            meal = day.get('meal', 'breakfast')
            rows = inventory(day)
            old_days[(day['date'], meal)] = rows
            for key in rows:
                old_names[meal].add(key[1])
                old_variants.add(key[3])
                old_items[key[3]] = rows[key]
            # Original breakfast nutrition report excludes the earlier cycle-only dates.
            if meal != 'breakfast' or day['date'] >= '2026-10-10':
                stats = old_stats[meal]
                stats['published_days'] += bool(rows)
                stats['names'].update(k[1] for k in rows)
                stats['variants'].update(k[3] for k in rows)
                stats['occurrences'] += len({(k[0], k[3]) for k in rows})
    prior_report_checks = {}
    for meal, stats in old_stats.items():
        prior_report_checks[meal] = {k: len(v) if isinstance(v, set) else v for k, v in stats.items()}
    dates = [(start + timedelta(days=i)).isoformat() for i in range((args.through - start).days + 1)]
    fresh = {}
    errors = []
    with ThreadPoolExecutor(max_workers=4) as pool:
        jobs = {pool.submit(fetch_day, day, cache, args.offline): day for day in dates}
        for future in as_completed(jobs):
            day = jobs[future]
            try:
                for record in future.result():
                    fresh[(day, record['meal'])] = record
                print(f'CHECKED {day}', flush=True)
            except Exception as error:
                errors.append({'date': day, 'error': str(error)})
                print(f'FAILED {day}: {error}', flush=True)
    inventories = {key: inventory(value) for key, value in fresh.items()}
    historical_changes = []
    historical_unavailable = []
    compared = Counter()
    for key, before in sorted(old_days.items()):
        if key not in inventories:
            continue
        compared[key[1]] += 1
        if before and not inventories[key]:
            historical_unavailable.append({'date': key[0], 'meal': key[1],
                                           'saved_rows': len(before), 'source_url': fresh[key]['source_url']})
            continue
        delta = differences(before, inventories[key])
        if delta['added'] or delta['removed']:
            historical_changes.append({'date': key[0], 'meal': key[1], **delta,
                                       'source_url': fresh[key]['source_url']})
    recent = []
    new_names = {}
    new_variants = {}
    cycles = []
    for (day, meal), rows in sorted(inventories.items()):
        if day < '2026-11-22':
            continue
        prior_day = (date.fromisoformat(day) - timedelta(days=28)).isoformat()
        baseline = old_days.get((prior_day, meal)) or inventories.get((prior_day, meal))
        current_names = {(k[0], k[1]) for k in rows}
        previous_names = {(k[0], k[1]) for k in baseline} if baseline else set()
        cycle = {'date': day, 'meal': meal, 'comparison_date': prior_day,
                 'comparison_source': 'original saved capture' if old_days.get((prior_day, meal)) else 'live API',
                 'comparable': bool(rows and baseline),
                 'exact_station_names_match': current_names == previous_names if rows and baseline else None,
                 'only_previous': sorted(previous_names - current_names) if rows and baseline else [],
                 'only_current': sorted(current_names - previous_names) if rows and baseline else []}
        if rows and baseline:
            cycle['recipe_and_filter_differences'] = differences(baseline, rows)
        cycles.append(cycle)
        recent.append({'date': day, 'meal': meal, 'published': bool(rows), 'unique_station_variants': len(rows),
                       'source_url': fresh[(day, meal)]['source_url'],
                       'matches_28_days_earlier': cycle['exact_station_names_match']})
        for key, item in rows.items():
            occurrence = {'date': day, 'meal': meal, 'station': item['station'],
                          'source_url': fresh[(day, meal)]['source_url']}
            if key[1] not in old_names[meal]:
                record = new_names.setdefault((meal, key[1]), {'name': item['name'], 'meal': meal, 'occurrences': []})
                if occurrence not in record['occurrences']:
                    record['occurrences'].append(occurrence)
            if key[3] not in old_variants:
                record = new_variants.setdefault(key[3], {'variant_id': key[3], 'item': item, 'occurrences': []})
                record['occurrences'].append(occurrence)
    for record in new_variants.values():
        item = record['item']
        candidates = [(variant, other) for variant, other in old_items.items()
                      if norm(other['name']) == norm(item['name'])]
        compared_fields = ('portion', 'calories', 'ingredients', 'mrnFull', 'customAllergens', 'nutrients')
        alternatives = []
        for variant, other in candidates:
            changes = {field: {'previous': other.get(field), 'current': item.get(field)}
                       for field in compared_fields if other.get(field) != item.get(field)}
            # Nutrient row IDs are transient; compare the actual published values.
            old_nutrients = {n['name']: [n.get('value'), n.get('uom')] for n in other.get('nutrients', [])}
            new_nutrients = {n['name']: [n.get('value'), n.get('uom')] for n in item.get('nutrients', [])}
            changes.pop('nutrients', None)
            nutrient_changes = {name: {'previous': old_nutrients.get(name), 'current': new_nutrients.get(name)}
                                for name in old_nutrients.keys() | new_nutrients.keys()
                                if old_nutrients.get(name) != new_nutrients.get(name)}
            if nutrient_changes:
                changes['nutrients'] = nutrient_changes
            alternatives.append({'previous_variant': variant, 'changes': changes})
        record['closest_previous_variants'] = sorted(alternatives, key=lambda r: len(r['changes']))[:3]
    report = {
        'through': str(args.through), 'location': 'SFU Dining Commons',
        'method': 'Fresh public API reads for every date and breakfast/lunch/dinner. Historical comparisons use station, normalized name and portion, original recipe/nutrition signature, and filter names; source IDs, row order and duplicate identical rows are ignored. No app data changed. No inference of zero for missing nutrition.',
        'source_capture_directory': str(cache.relative_to(ROOT)),
        'checked_at_range': [min(v['checked_at'] for v in fresh.values()), max(v['checked_at'] for v in fresh.values())],
        'request_errors': errors,
        'prior_report_statistics_recomputed': prior_report_checks,
        'historical_slots_compared': dict(compared),
        'historical_changed_slots': len(historical_changes),
        'historical_published_slots_available_for_direct_comparison': sum(bool(old_days[k] and inventories[k]) for k in old_days.keys() & inventories.keys()),
        'historical_published_slots_now_unavailable': historical_unavailable,
        'historical_changes': historical_changes,
        'recent_menus': recent,
        'new_names_by_meal': list(new_names.values()),
        'new_recipe_nutrition_variants': list(new_variants.values()),
        'recent_28_day_comparisons': cycles,
        'limits': 'A live recheck tests current publication against saved evidence, not the physical food served. Historical captures and previous reports are preserved. Nutrition-modal verification is recorded separately; API comparison alone is not a new rendered-modal check. A 28-day match does not prove future repeats or the assumed Grill House alternation.',
    }
    write(out / 'audit.json', report)
    with (out / 'daily-coverage.csv').open('w', encoding='utf-8-sig', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=list(recent[0]))
        writer.writeheader()
        writer.writerows(recent)
    lines = [f'SFU Dining Commons menu recheck through {args.through}', '',
             f'Historical meal/date slots checked: {sum(compared.values())}. Previously published but currently unavailable: {len(historical_unavailable)}. Accessible menus with content changes: {len(historical_changes)}.',
             f'New food names within their meal: {len(new_names)}. New recipe/nutrition signatures across all meals: {len(new_variants)}.',
             f'Failed dates: {len(errors)}.', '', 'RECENT MENUS']
    for r in recent:
        lines.append(f"{r['date']} {r['meal']}: {r['unique_station_variants']} unique station/recipe rows; 28-day name match: {r['matches_28_days_earlier']}")
    lines += ['', 'NEW FOOD NAMES WITHIN EACH MEAL']
    for r in new_names.values():
        lines.append(f"{r['meal']}: {r['name']} ({', '.join(sorted({o['date'] for o in r['occurrences']}))})")
    if not new_names:
        lines.append('None. Every currently listed dish name was already captured within the same meal.')
    lines += ['', 'DIFFERENCES FROM THE FOUR-WEEK COMPARISON MENUS',
              'Comparisons use saved October 29/30 captures because these dates are no longer available live.']
    for r in cycles:
        if r['comparable'] and (r['only_previous'] or r['only_current']):
            lines.append(f"{r['date']} {r['meal']}: no longer listed: {', '.join(name for _, name in r['only_previous']) or 'none'}; newly listed: {', '.join(name for _, name in r['only_current']) or 'none'}.")
    lines += ['', 'NEW SOURCE NUTRITION SIGNATURES']
    for r in new_variants.values():
        lines.append(f"{r['item']['name']} ({r['occurrences'][0]['date']}, {r['occurrences'][0]['meal']}): {json.dumps(r['closest_previous_variants'][0]['changes'], ensure_ascii=False)}")
    lines += ['', 'HISTORICAL RECHECK LIMIT',
              f"Previously published historical menus available for direct live comparison: {report['historical_published_slots_available_for_direct_comparison']}. Empty live responses do not invalidate the saved captures or establish that food was not served.",
              'November 22-25 currently have no published menus in the API; November 26-27 do.',
              'See evidence-validation.json for revalidation of the original saved nutrition modals, cycle statistics, and new rendered-site checks.']
    lines += ['', report['limits'], '', 'Full details: audit.json; daily-coverage.csv.']
    (out / 'summary.txt').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print('\n'.join(lines), flush=True)
    if errors:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
