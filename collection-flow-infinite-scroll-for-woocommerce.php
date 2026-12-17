<?php
/**
 * Plugin Name:       Collection Flow – Infinite Scroll for WooCommerce
 * Description:       Infinite scroll for WooCommerce product collections.
 * Version:           1.4.0
 * Requires at least: 6.2
 * Requires PHP:      7.4
 * Requires Plugins:  woocommerce
 * Author:            VSWISSPLUGS
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       collection-flow-infinite-scroll-for-woocommerce
 * Domain Path:       /languages
 *
 * @package CFISFW
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/includes/cfisfw-uninstall.php';

if ( ! function_exists( 'cfisfw_fs' ) ) {
	/**
	 * Helper for easy access to this plugin's Freemius instance.
	 *
	 * @return Freemius
	 */
	function cfisfw_fs() {
		global $cfisfw_fs;

		if ( ! isset( $cfisfw_fs ) ) {
			// Include Freemius SDK.
			require_once dirname( __FILE__ ) . '/vendor/freemius/start.php';

			$cfisfw_fs = fs_dynamic_init(
				array(
					'id'               => '47026',
					'slug'             => 'collection-flow-infinite-scroll-for-woocommerce',
					'type'             => 'plugin',
					'public_key'       => 'pk_a99e81abdbb27030adf4a57d4e46a',
					'is_premium'       => false,
					'is_premium_only'  => false,
					'has_premium_version' => true,
					'premium_suffix'   => 'Pro',
					'has_addons'       => false,
					'has_paid_plans'   => true,
					'is_org_compliant' => true,
					'trial'            => array(
						'days'               => 7,
						'is_require_payment' => false,
					),
					'menu'             => array(
						'slug'    => 'collection-flow-infinite-scroll-for-woocommerce',
						'support' => false,
						'parent'  => array(
							'slug' => 'woocommerce',
						),
					),
				)
			);
		}

		return $cfisfw_fs;
	}

	// Init Freemius.
	cfisfw_fs();
	// Clean up after the plugin is deleted (Freemius runs this instead of uninstall.php).
	cfisfw_fs()->add_action( 'after_uninstall', 'cfisfw_uninstall_cleanup' );
	// Signal that SDK was initiated.
	do_action( 'cfisfw_fs_loaded' );
}

define( 'CFISFW_VERSION', '1.4.0' );
define( 'CFISFW_FILE', __FILE__ );
define( 'CFISFW_DIR', plugin_dir_path( __FILE__ ) );
define( 'CFISFW_URL', plugin_dir_url( __FILE__ ) );

// Declare compatibility with WooCommerce High-Performance Order Storage and
// the Cart and Checkout blocks (the plugin does not change the cart or checkout).
add_action(
	'before_woocommerce_init',
	function () {
		if ( class_exists( '\Automattic\WooCommerce\Utilities\FeaturesUtil' ) ) {
			\Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility( 'custom_order_tables', __FILE__, true );
			\Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility( 'cart_checkout_blocks', __FILE__, true );
		}
	}
);

/**
 * "Settings" link under the plugin's name on the Plugins screen.
 *
 * @param array $links Action links.
 * @return array
 */
function cfisfw_settings_link( $links ) {
	if ( current_user_can( 'manage_woocommerce' ) ) {
		array_unshift( $links, '<a href="' . esc_url( admin_url( 'admin.php?page=collection-flow-infinite-scroll-for-woocommerce' ) ) . '">' . esc_html__( 'Settings', 'collection-flow-infinite-scroll-for-woocommerce' ) . '</a>' );
	}
	return $links;
}
add_filter( 'plugin_action_links_' . plugin_basename( __FILE__ ), 'cfisfw_settings_link' );

/**
 * Boot the plugin once all plugins are loaded, if WooCommerce is active.
 */
function cfisfw_boot() {
	if ( ! class_exists( 'WooCommerce' ) ) {
		add_action( 'admin_notices', 'cfisfw_missing_woocommerce_notice' );
		return;
	}

	require_once CFISFW_DIR . 'includes/class-cfisfw-plugin.php';
	CFISFW_Plugin::instance();
}
add_action( 'plugins_loaded', 'cfisfw_boot' );

/**
 * Admin notice shown when WooCommerce is not active.
 */
function cfisfw_missing_woocommerce_notice() {
	if ( ! current_user_can( 'activate_plugins' ) ) {
		return;
	}
	echo '<div class="notice notice-error"><p>';
	echo esc_html__( 'Collection Flow – Infinite Scroll for WooCommerce requires WooCommerce to be installed and active.', 'collection-flow-infinite-scroll-for-woocommerce' );
	echo '</p></div>';
}
