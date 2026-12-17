=== Collection Flow – Infinite Scroll for WooCommerce ===
Contributors: vswissplugsapp
Tags: woocommerce, infinite scroll, load more, ajax pagination, shop
Requires at least: 6.2
Tested up to: 7.2
Requires PHP: 7.4
Requires Plugins: woocommerce
Stable tag: 1.4.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Infinite scroll or a "Load more" button for WooCommerce shop and category pages. Works with classic and block themes.

== Description ==

Collection Flow replaces the page numbers on your shop, category and tag pages with smooth infinite scrolling. Products load as the visitor scrolls, or when they press a "Load more" button.

= Features =

* Automatic loading while scrolling, or a "Load more" button
* Adjustable trigger distance
* Product counter under the list ("Showing 8 of 24 products"), and the theme's "Showing 1–8 of 24 results" line follows the loaded products
* "Show previous products" link when a visitor lands on a later page (for example `/shop/page/3/` from a search engine)
* "Back to top" button after a long scroll
* "Check my theme" button in the settings: says in plain words whether the plugin finds your shop's product list and page links
* "Add to cart" works on loaded products in block themes, and the Product Filters block is followed
* Works with classic themes and the block theme Product Collection block
* Falls back to normal pagination without JavaScript, with a retry on network errors
* Respects the "reduce motion" accessibility setting
* Fires a `cfisfw:loaded` event on `document` (the native hook, no jQuery needed); the classic `post-load` event is also emitted when jQuery is present on the page
* Only acts on the archive's own product list, marked by the plugin before looking at any page links, and only when it clearly owns its pagination; other product grids and their page links are left alone, also on an empty archive
* Keyboard and screen reader friendly: after "Load more", focus moves to the first new product and the number of added products is announced; after a failure, focus goes to the retry button or the "Open the next page" link
* Checks every loaded page before adding products, including the address it was finally served from after a redirect, and never loads the same page twice

= Pro =

This plugin is complete on its own. A separate Pro plugin, sold and distributed outside WordPress.org, adds:

* Back button keeps the visitor's place: after opening a product, Back returns to the same product in the list
* "Load previous products" button when a visitor lands on a later page
* Hybrid mode: load N pages automatically, then show a button
* A different loading mode on phones
* Preloading of the next page, a progress bar, a fade-in for new products and button colors
* Google Analytics 4 / Tag Manager events for loaded pages
* Page builder mode for shop pages built with Elementor Pro, Divi and similar builders
* Update the browser address while scrolling, so shared links open the last loaded page
* Custom texts for the button, loading and end-of-list messages
* Custom CSS selectors for themes with custom markup

Pro is a monthly subscription for one site, with a 7-day free trial and no card required. Licensing, payments and updates are handled by [Freemius](https://freemius.com/).

== Installation ==

1. Install and activate WooCommerce.
2. Upload the plugin folder to `/wp-content/plugins/`, or install it from the Plugins screen.
3. Activate the plugin, then open WooCommerce › Collection Flow.
4. Choose a mode: "Automatic while scrolling" or "Load more" button. In Pro, "Pages loaded automatically" gives the hybrid mode (for example 3 = three pages while scrolling, then the button; 0 = never stop).
5. Press "Check my theme" on the same page: it opens your shop page in the background and says whether the product list, its page links and the next-page link are found.
6. Open your shop page and scroll to check. If nothing changes, see "Does it work with my theme?" below.

== Frequently Asked Questions ==

= Does it work with my theme? =

It works with WooCommerce's default markup and with block themes. The script needs four things on the page: the product list, one product, the pagination block and its "next" link. The archive's own product list is marked by the plugin with a `data-cfisfw-main` attribute (on the list of the main loop in classic templates, and on the product list of the Product Collection block that inherits the archive query). Only a marked list is ever enhanced: other product grids on the page, such as a `[products]` shortcode, keep their own page links, also when the archive itself is empty. If the archive's list is not marked, cannot be identified with certainty or has no "next" link, the script does nothing and your normal page numbers stay. If your theme uses custom markup, Pro lets you set these CSS selectors. A custom template that prints its own product list can opt in by adding `data-cfisfw-main` to that list (the element that matches the products container selector).

Page builders such as Elementor Pro (Archive Products) or Divi (Shop module) print the shop with their own product grid, which the plugin does not mark. When a paginated shop page has no marked list, a notice on the Plugins screen and on WooCommerce › Collection Flow names that page; the normal page numbers keep working there. Developers can mark such a grid with the `cfisfw_mark_loop` filter (return `true` for the loop that should get infinite scrolling). The "Check my theme" button on the settings page shows what the plugin finds on your shop page.

= What if a page cannot be loaded? =

On a network error a message and the "Load more" button appear, so the visitor can retry, with a link to open the page normally. If a loaded page does not contain the same product list with its own pagination, if it was redirected to a page already shown or to another site, or if its "next" link points back to a page already shown, nothing is added, loading stops and the visitor gets a link to open that page normally.

= Is it accessible with a keyboard and a screen reader? =

Yes. The "Load more" button is a real button. When a visitor activates it (mouse, Enter or Space), focus moves to the first product that was added, so Tab continues through the new products, and "4 products added" is announced. If the visitor moves focus elsewhere while the page is loading, focus stays where they put it; the products are still added and announced. Automatic loading while scrolling never moves focus. If a page fails to load and focus is still on the button, focus goes to the retry button, or to the "Open the next page" link when loading cannot continue; both stay available in any case. The button stays focusable while a page is loading.

= How do I go back to the normal page numbers? =

Untick "Enable on shop and category pages" and save. The script is then no longer loaded and the theme's page numbers stay visible.

= What happens to the settings when I delete the plugin? =

By default they are kept, so a reinstall starts with your settings. To remove them, tick "Delete all plugin data when the plugin is deleted" under WooCommerce › Collection Flow › Plugin data and save before deleting the plugin. Products, orders and your theme are never changed.

= My theme has its own infinite scroll or AJAX pagination =

Turn one of the two off: two infinite scroll features on the same page compete (for example Woodmart, Flatsome or Astra Pro's own option). Masonry or isotope grids need to place new products when the `cfisfw:loaded` event fires.

= What happens if JavaScript is off? =

Visitors see the normal page numbers.

== Screenshots ==

1. Automatic mode: the next products load while the shopper scrolls.
2. "Load more" mode: a button adds the next page of products.
3. End of the list: a short message once every product is shown.
4. If a page cannot be loaded, the shopper can retry or open the next page normally.
5. On a phone: "Load more" button, then the next products added below.

== Changelog ==

= 1.4.0 =
* New: "Back to top" button after a long scroll (setting, on by default).
* New: "Check my theme" button on the settings page: it opens the shop page in the background and says whether the product list, its page links and the next-page link are found.
* New: "Settings" link on the Plugins screen; compatibility with the Cart and Checkout blocks declared.
* New: block themes give the buttons their own button style (`wp-element-button`); the product list is marked `aria-busy` while a page loads; lazy-load plugins built on vanilla-lazyload (WP Rocket, Perfmatters) see the new images.
* New for developers: `cfisfw_is_active` and `cfisfw_settings` filters, and `direction` in the `cfisfw:loaded` event.
* Change: the screen reader message uses a correct plural ("1 product added", "4 products added").

= 1.3.6 =
* Fix (block themes such as Twenty Twenty-Five): "Add to cart" now works on the products added by infinite scroll. WooCommerce's button there is run by the Interactivity API, which does not start on products added later; the plugin adds them through the WooCommerce Store API and refreshes the mini-cart.
* Fix (block themes): after the Product Filters block (or a Product Collection that changes page without reloading) replaces the product list, infinite scroll starts again from the new list, so products of the unfiltered list are no longer added.
* Fix (classic themes such as Storefront): when the number of products per page is not a multiple of the number of columns, the loaded pages no longer leave gaps in the grid.
* Fix: a product list whose classes are changed by another script after the page loads (masonry, animations, delayed JavaScript) no longer stops loading at page 2.
* Fix: a page that does not answer within 30 seconds shows the error message and the retry button instead of "Loading…" forever (filter `cfisfw_timeout`).
* Fix: images of loaded pages are lazy-loaded, and the high fetch priority WordPress gives to the top of a page is removed from them.
* Fix: a product that is already in the list (new products published while the visitor browses, random order) is not added twice.
* Fix: right-to-left languages get the spacing on the correct side, and the status line keeps its height, so "Loading…" no longer moves the page.
* New: product counter under the list ("Showing 8 of 24 products"), setting "Show the product counter" (on by default). The theme's "Showing 1–8 of 24 results" line is updated as pages are added.
* New: "Show previous products" link above the list when a later page is opened directly (search engines, shared links).
* New: notice on the Plugins screen and the settings page when the product list of a paginated shop page cannot be found (for example a page builder grid), and the `cfisfw_mark_loop` filter for developers.

= 1.3.5 =
* Fix: if another script's listener for the `cfisfw:loaded` or `post-load` event throws an error, the products that were just loaded are still kept and the next page still loads. The "Products added" message and focus handling complete as usual, and the error is written to the browser console. Only a failed request or a page that cannot be used shows the error message and the retry button.

= 1.3.4 =
* New setting "Delete all plugin data when the plugin is deleted" (WooCommerce › Collection Flow › Plugin data), off by default. When ticked, deleting the plugin also deletes its settings; otherwise they are kept for a later reinstall. On multisite each site follows its own setting.

= 1.3.3 =
* Keyboard focus: when a "Load more" request completes, focus moves only if it is still on the "Load more" button or on another load control that is about to be hidden. If the visitor has moved to another control while the page was loading, focus stays there. The "Products added" announcement, the error message, the retry button and the "Open the next page" link work as before.
* Documentation: "Enable on shop and category pages" is described as the way back to the normal page numbers.

= 1.3.2 =
* Only a product list marked as the archive's own list (`data-cfisfw-main`) is enhanced. On an empty archive, or when the main list is not marked, every other product list (for example a paginated `[products]` shortcode) keeps its own page links. Custom templates can still add `data-cfisfw-main` to their list.
* In block themes the mark is now on the product list of the Product Collection block that inherits the archive query, not on the block around it. In classic templates only the main query's list is marked, once.
* Keyboard and screen readers: after "Load more", focus moves to the first new product and the number of added products is announced. Automatic loading never moves focus. After a failure, focus goes to the retry button or to the "Open the next page" link. The button keeps focus while a page loads.
* Visible focus outline on the button, the "Open the next page" link and the first new product.

= 1.3.1 =
* The archive's own product list is now identified before looking at "next" links, so another paginated product grid on the page (for example a second Product Collection block) can no longer take over, including on the archive's last page. When the archive's list cannot be identified with certainty, the normal page links stay.
* Redirected pages are checked at the address they were finally served from: a redirect to a page already shown or to another site adds nothing, and relative page links are read against the final address.
* The `cfisfw:loaded` event uses the address the page was served from (it also gives `requestedUrl`).

= 1.3.0 =
* The product list is identified by its position in the page, so a Query Loop or another product grid before or after it is never mixed in.
* Each next page must contain the same product list with its own pagination; otherwise loading stops and a link opens the next page normally.
* A page that links back to a page already loaded (a loop) stops loading instead of repeating products.
* If a page cannot be loaded, the button stays available and a link opens that page normally.
* The jQuery "post-load" event is sent only when jQuery is present; the "cfisfw:loaded" event is always sent.

= 1.2.0 =
* Automatic mode checks again after every page, so loading no longer stops when the end of the list is still on screen.
* The product list, its pagination and its "next" link are now taken from the same block. Other lists on the page are left alone, and if the page is ambiguous the normal page links stay.
* Settings fields have proper labels and help texts for screen readers.

= 1.1.1 =
* The plugin no longer contains any Pro code or locked settings.
* Fixed automatic loading when the trigger distance is saved as text.

= 1.1.0 =
* Core features.

= 1.0.0 =
* First release.
