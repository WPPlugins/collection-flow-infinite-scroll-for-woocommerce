<?php
/**
 * Main plugin class.
 *
 * @package CFISFW
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Plugin bootstrap. Feature code goes in additional classes under includes/.
 */
final class CFISFW_Plugin {

	/**
	 * Admin page slug (matches the Freemius menu slug).
	 */
	const MENU_SLUG = 'collection-flow-infinite-scroll-for-woocommerce';

	/**
	 * Singleton instance.
	 *
	 * @var CFISFW_Plugin|null
	 */
	private static $instance = null;

	/**
	 * Get the singleton instance.
	 *
	 * @return CFISFW_Plugin
	 */
	public static function instance() {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	/**
	 * Register hooks.
	 */
	private function __construct() {
		add_action( 'init', array( $this, 'load_textdomain' ) );
		add_action( 'admin_menu', array( $this, 'register_menu' ), 99 );
		add_filter( 'option_page_capability_cfisfw_settings', array( $this, 'settings_capability' ) );
		$this->load_features();
	}

	/**
	 * Capability required to save the settings form.
	 *
	 * @return string
	 */
	public function settings_capability() {
		return 'manage_woocommerce';
	}

	/**
	 * Read one setting, falling back to a default.
	 *
	 * @param string $key     Setting key.
	 * @param mixed  $default Default value.
	 * @return mixed
	 */
	public static function get_setting( $key, $default = '' ) {
		$settings = get_option( 'cfisfw_settings', array() );
		return ( is_array( $settings ) && isset( $settings[ $key ] ) ) ? $settings[ $key ] : $default;
	}

	/**
	 * Load feature code.
	 */
	private function load_features() {
		require_once CFISFW_DIR . 'includes/class-cfisfw-features.php';
		CFISFW_Features::init();
	}

	/**
	 * Load translations.
	 */
	public function load_textdomain() {
		load_plugin_textdomain( 'collection-flow-infinite-scroll-for-woocommerce', false, dirname( plugin_basename( CFISFW_FILE ) ) . '/languages' );
	}

	/**
	 * Add the settings page under the WooCommerce menu.
	 */
	public function register_menu() {
		add_submenu_page(
			'woocommerce',
			__( 'Collection Flow', 'collection-flow-infinite-scroll-for-woocommerce' ),
			__( 'Collection Flow', 'collection-flow-infinite-scroll-for-woocommerce' ),
			'manage_woocommerce',
			self::MENU_SLUG,
			array( $this, 'render_settings_page' )
		);
	}

	/**
	 * Render the settings page.
	 */
	public function render_settings_page() {
		if ( ! current_user_can( 'manage_woocommerce' ) ) {
			return;
		}
		echo '<div class="wrap">';
		echo '<h1>' . esc_html( get_admin_page_title() ) . '</h1>';
		settings_errors();
		printf(
			'<p>%s <a href="%s">%s</a></p>',
			esc_html__( 'A Pro version with more options is available separately.', 'collection-flow-infinite-scroll-for-woocommerce' ),
			esc_url( cfisfw_fs()->get_upgrade_url() ),
			esc_html__( 'Learn about Pro', 'collection-flow-infinite-scroll-for-woocommerce' )
		);
		do_action( 'cfisfw_before_settings_form' );
		echo '<form method="post" action="options.php">';
		settings_fields( 'cfisfw_settings' );
		do_settings_sections( self::MENU_SLUG );
		submit_button();
		echo '</form>';
		do_action( 'cfisfw_after_settings_form' );
		echo '</div>';
	}
}
