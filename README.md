# 351

A concept mobile nutrition app for SFU Dining Commons and campus vending machines, created for IAT 351.

Open `app/index.html` to preview the app. The Menu tab shows Dining Commons; its main dropdown includes Other for Vending Machines, Starbucks, and Tim Hortons. Source selection is also available in the tray menu. Dining Commons and Vending Machines have items; the caf? menus show an empty state. Snack Machine is the only published vending machine, with 34 distinct products from 39 included photographed slots; the two unresolved items remain excluded.

Snack nutrition is scaled to prototype bags, bars, cookies and rolls using typical retail sizes recorded in `app/scripts/snack-package-sizes.json`. These are package assumptions, with explicit assumed gram bases for the incomplete Takis and Rainbow Mix labels. Missing nutrients remain unavailable; nutrition source links are retained. Other researched machines remain outside the app menu.

The checked-in `app/src/data/vending-machines.js` is generated with `python app/scripts/build_snack_menu.py` from the local report `reports/vending-machines/snacks/nutrition/nutrition.json`. Reports are Git-ignored; the generated app data is checked in so previews do not depend on those local research files.

Validate the vending flow with `python app/scripts/check_vending_menu.py` (requires Playwright and Chromium). It checks mobile and desktop layouts, deduplicated inventory, package scaling, partial nutrition, saved Snacks, Add More, and switching menu sources and dates.
