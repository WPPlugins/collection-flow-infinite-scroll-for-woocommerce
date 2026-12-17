<?php
/**
 * Cleanup when the plugin is deleted.
 *
 * Called by uninstall.php, or, in the editions that ship without uninstall.php,
 * by the after_uninstall action of the licensing SDK (see the main file).
 *
 * Data inventory (grep of the source, version 1.3.6):
 * - Options: cfisfw_settings (settings array), cfisfw_delete_data (this opt-in, '1' or '0').
 * - Transients: cfisfw_unmarked (address of a shop page whose product list
 *   could not be found, shown in an admin notice; expires after a week).
 * - Scheduled events (WP-Cron, Action Scheduler): none.
 * - Custom tables: none.
 * - Post types, posts, post meta, order meta, user meta: none.
 * The licensing SDK, where present, removes its own data itself.
 *
 * "Delete all plugin data when the plugin is deleted" off (default): only
 * the transient is removed (there are no scheduled events), so the
 * settings stay for a later reinstall. On: everything listed above. Products,
 * orders and the theme are never touched. On multisite every site is cleaned
 * according to its own setting.
 *
 * @package CFISFW
 */

defined( 'ABSPATH' ) || exit;

/**
 * Clean up every site (multisite) or the current site.
 */
function cfisfw_uninstall_cleanup() {
	if ( ! is_multisite() ) {
		cfisfw_uninstall_site();
		return;
	}
	foreach ( get_sites(
		array(
			'fields' => 'ids',
			'number' => 0,
		)
	) as $site_id ) {
		switch_to_blog( (int) $site_id );
		cfisfw_uninstall_site();
		restore_current_blog();
	}
}

/**
 * Clean up the current site.
 */
function cfisfw_uninstall_site() {
	// Removed in any case (the plugin has no scheduled events).
	delete_transient( 'cfisfw_unmarked' );
	if ( '1' !== (string) get_option( 'cfisfw_delete_data', '0' ) ) {
		return;
	}
	delete_option( 'cfisfw_settings' );
	delete_option( 'cfisfw_delete_data' );
}
