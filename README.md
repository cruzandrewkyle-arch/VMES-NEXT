This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Members

- Andrew Kyle L. Cruz
- Justin Miguel A. Encarnado

## Admin workspace setup

The Next.js admin area includes the account directory, menu editor, and reservation queue from the PHP application. Before using these screens, apply [`supabase/migrations/20261120230000_admin_workspace.sql`](./supabase/migrations/20261120230000_admin_workspace.sql) to the same Supabase project used by the app (for example, paste it into the Supabase SQL Editor and run it). It adds admin-only policies and database functions for guarded account, menu, and reservation changes, and configures the public `menu` image bucket.

The admin Reports page provides daily, weekly, and monthly received-sales summaries, a category chart, scheduled date/time details, and CSV downloads. Apply [`supabase/migrations/20261205000200_menu_item_sales_categories.sql`](./supabase/migrations/20261205000200_menu_item_sales_categories.sql) and then [`supabase/migrations/20261205000300_remove_snacks_category.sql`](./supabase/migrations/20261205000300_remove_snacks_category.sql) to enable menu sales categories; the second migration moves Snacks items into Meals. Set an item's category in the Menu editor, including the Add-on categories table for drinks and other add-ons; items without a category are reported as Uncategorized. Reports refresh every 30 seconds and include reservations marked received.

Do not put a Supabase service-role key in the Next.js app or Vercel environment variables exposed to the browser. The admin operations use the signed-in user and database-side admin checks.

## DLSAU ID verification

Apply [`supabase/migrations/20261205010000_id_verification_documents.sql`](./supabase/migrations/20261205010000_id_verification_documents.sql) to the same Supabase project. Registration captures or uploads a DLSAU ID, reads its details in the browser, and stores the image in the private `id-verification` bucket for review by active VMES administrators. The user must consent before submitting the ID. Admins can view a short-lived signed link and approve or reject the document from the account directory. Pending documents do not block account use; accounts without an uploaded document are directed to the private ID submission page when they next log in.

ID images are deleted after 30 days by the daily Vercel cron at `/api/cron/cleanup-id-documents`; review status remains after image deletion, so approval does not expire with the image. Configure `CRON_SECRET` and `SUPABASE_SERVICE_ROLE_KEY` as server-only deployment environment variables; never prefix either with `NEXT_PUBLIC_`. The cron endpoint uses the service-role key only on the server. The OCR is an autofill aid, not identity or authenticity proof; staff must review the submitted ID.

## Store menus

To seed or restore the menu data for all three stores in one run, apply [`supabase/migrations/20261121002000_all_store_menus.sql`](./supabase/migrations/20261121002000_all_store_menus.sql) in the Supabase SQL Editor. It adds any missing VMES daily dishes, sets VMES Chicken Adobo to ₱100, replaces Potato Corner's old items with six flavored-fries sizes, and leaves Siomai House with Pork-Shrimp Siomai (₱60) and Gulaman (₱20). Customers can optionally add rice to Pork-Shrimp Siomai for ₱15 per serving. It is safe to run again; the VMES items are not duplicated and the Potato Corner and Siomai House menus are reset to the listed items.

To rename VMES Burger Meal to Burger Steak and permanently remove VMES Flavored Fries - Regular, Flavored Fries - Tera, and Iced Tea from the menu, apply [`supabase/migrations/20261215010000_correct_vmes_menu_items.sql`](./supabase/migrations/20261215010000_correct_vmes_menu_items.sql), then [`supabase/migrations/20261215020000_remove_misplaced_vmes_menu_items.sql`](./supabase/migrations/20261215020000_remove_misplaced_vmes_menu_items.sql). The removal is limited to VMES, so Potato Corner's fries remain unchanged.

To restore only Potato Corner's Regular and Tera fries without resetting its other menu items, apply [`supabase/migrations/20261128000000_restore_potato_corner_fries.sql`](./supabase/migrations/20261128000000_restore_potato_corner_fries.sql) in the Supabase SQL Editor. It adds either item if missing and makes both available at their seeded prices.

To add the Tender Juicy stall and its breakfast, hotdog, and sandwich menu, apply [`supabase/migrations/20261127002000_add_tender_juicy_store.sql`](./supabase/migrations/20261127002000_add_tender_juicy_store.sql) first, then [`supabase/migrations/20261127003000_tender_juicy_menu_and_orders.sql`](./supabase/migrations/20261127003000_tender_juicy_menu_and_orders.sql). The second migration seeds or updates its 20 items and enables admin editing and customer checkout for the new stall.

To add VMES Fried Noodles and its pictured noodle and dimsum menu, apply [`supabase/migrations/20261222000000_add_vmes_fried_noodles_store.sql`](./supabase/migrations/20261222000000_add_vmes_fried_noodles_store.sql). It adds the store, enables menu administration, seeds four noodle meals and six dimsum topping options, plus 4-piece Siomai and Sharksfin as standalone meals. If the original migration has already been applied, apply [`supabase/migrations/20261222010000_fried_noodles_dimsum_meals.sql`](./supabase/migrations/20261222010000_fried_noodles_dimsum_meals.sql) to move those two 4-piece items from add-ons to meals. Iced Tea, Siopao Asado, other standalone dimsum orders, and rice-topping orders are excluded.

If the 4-piece Siomai or Sharksfin meals were mistakenly moved to the VMES Canteen store, apply [`supabase/migrations/20261222020000_restore_fried_noodles_items.sql`](./supabase/migrations/20261222020000_restore_fried_noodles_items.sql) to return them to VMES Fried Noodles.

Apply [`supabase/migrations/20261222030000_fix_admin_menu_item_save.sql`](./supabase/migrations/20261222030000_fix_admin_menu_item_save.sql) to enable menu item saves with stock quantities. It also restores misplaced 4-piece Siomai and Sharksfin meals to VMES Fried Noodles.

To set up VMES drink extras, apply [`supabase/migrations/20261127000000_vmes_drinks_menu.sql`](./supabase/migrations/20261127000000_vmes_drinks_menu.sql), then [`supabase/migrations/20261127001000_vmes_drink_extras.sql`](./supabase/migrations/20261127001000_vmes_drink_extras.sql). The drinks appear as selectable add-ons when adding a VMES meal, not as standalone menu items. Customers can select multiple drinks per meal; each is charged per serving. Bottled water (big) is ₱25 and small is ₱20. Soda in Can, Bottled Soda, and the old un-sized bottled-water item are hidden.

VMES items in the customer menu also offer optional extra rice (+₱15) per serving.

New menu items are available by default; administrators can uncheck **Show on customer menu and allow orders** to hide an item. Apply [`supabase/migrations/20261123004000_default_new_menu_items_available.sql`](./supabase/migrations/20261123004000_default_new_menu_items_available.sql) to set this as the database default. It changes no existing items.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Install VMES as an app

VMES is an installable Progressive Web App. The site header's **Get the app** button opens the browser's install prompt when supported, or provides the device-specific steps to add VMES to the home screen. The installed app opens the same live site, so an internet connection is required for menus, accounts, and reservations. The service worker does not cache private or personalized pages.

Deployments must use HTTPS for browser installation; `localhost` is supported for local development. App icons and manifest metadata are in `public/icons` and `src/app/manifest.js`.

## Customer checkout

Apply [`supabase/migrations/20261122000000_customer_checkout.sql`](./supabase/migrations/20261122000000_customer_checkout.sql) to the same Supabase project before enabling customer checkout. It adds campus pickup/delivery and payment details to reservations and a database-validated order function. Customers choose an active time slot and use a `@dlsau.edu.ph` email. GCash payments use the QR shown at checkout and on order confirmation; payments are manually verified by canteen staff, not processed by the app.

Apply [`supabase/migrations/20261215000000_delivery_only_time_slots.sql`](./supabase/migrations/20261215000000_delivery_only_time_slots.sql) to set delivery-only times to 10:00 AM and 2:30 PM. Pickup time is entered directly and must be between 7:30 AM and 5:00 PM.

Customers may have only one active order at a time. In **My orders**, customers can track each reservation as it moves from **Placed** through **Preparing** and **Ready** to **Received**. Once every reservation in a checkout is marked **Received** by staff, the customer can place another order. Cancelled orders also release the ordering lock.

Each checkout has a unique order QR on its receipt and in **My orders**. Apply [`supabase/migrations/20261222190400_admin_receive_order_group.sql`](./supabase/migrations/20261222190400_admin_receive_order_group.sql) before using the counter scanner. Staff can scan the QR from **Admin → Order management** to mark every reservation in that checkout **Received** once all are **Ready**. Camera permission is required, and staff can still search by reservation reference.

You can start editing the page by modifying `app/page.js`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
