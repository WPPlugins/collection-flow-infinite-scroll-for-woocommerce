<?php
/**
 * Infinite scroll for WooCommerce product archives.
 *
 * @package CFISFW
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Registers settings and loads the front-end script on product archives.
 */
final class CFISFW_Features {

	/**
	 * Whether the archive's own product list was marked on this request.
	 *
	 * @var bool
	 */
	private static $marked = false;

	/**
	 * Hook everything up.
	 */
	public static function init() {
		add_action( 'admin_init', array( __CLASS__, 'register_settings' ) );
		add_action( 'admin_init', array( __CLASS__, 'register_data_setting' ), 11 );
		add_action( 'admin_init', array( __CLASS__, 'register_check_section' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'admin_assets' ) );
		add_action( 'admin_notices', array( __CLASS__, 'unmarked_notice' ) );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'enqueue' ) );
		add_action( 'wp_footer', array( __CLASS__, 'note_unmarked' ) );
		add_filter( 'render_block_woocommerce/product-template', array( __CLASS__, 'mark_main_template' ), 10, 3 );
		add_filter( 'woocommerce_product_loop_start', array( __CLASS__, 'mark_main_loop' ) );
	}

	/**
	 * Whether the script runs on this request: enabled, on a product archive.
	 *
	 * @return bool
	 */
	public static function is_active_here() {
		if ( is_admin() || ! function_exists( 'is_shop' ) ) {
			return false;
		}
		$settings = self::settings();
		if ( '1' !== (string) $settings['enabled'] ) {
			return false;
		}
		$active = is_shop() || is_product_taxonomy() || is_product_category() || is_product_tag();
		/**
		 * Whether infinite scroll runs on this page (shop, product categories,
		 * tags and other product taxonomies by default).
		 *
		 * @param bool $active Default decision.
		 */
		return (bool) apply_filters( 'cfisfw_is_active', $active );
	}

	/**
	 * Add the data-cfisfw-main attribute to the first tag of some HTML.
	 *
	 * @param string $html Markup.
	 * @return string
	 */
	private static function add_main_marker( $html ) {
		if ( ! class_exists( 'WP_HTML_Tag_Processor' ) ) {
			return $html;
		}
		$tags = new WP_HTML_Tag_Processor( $html );
		if ( ! $tags->next_tag() ) {
			return $html;
		}
		$tags->set_attribute( 'data-cfisfw-main', '1' );
		return $tags->get_updated_html();
	}

	/**
	 * Mark the product list of the Product Collection block that shows the
	 * archive's own products (it inherits the query from the template). The mark
	 * goes on the list itself, not on the block around it, so nothing else inside
	 * that block (for example a shortcode in its "No results" content) can be
	 * taken for it. When the archive is empty the block renders no list and
	 * nothing is marked. Other Product Collection blocks are not marked.
	 *
	 * @param string        $html     Rendered product template (the list).
	 * @param array         $block    Parsed block.
	 * @param WP_Block|null $instance Block instance, with the context of its Product Collection.
	 * @return string
	 */
	public static function mark_main_template( $html, $block, $instance = null ) {
		if ( '' === trim( $html ) || ! ( $instance instanceof WP_Block ) || empty( $instance->context['query']['inherit'] ) || ! self::is_active_here() ) {
			return $html;
		}
		self::$marked = true;
		return self::add_main_marker( $html );
	}

	/**
	 * Mark the product list of the archive's main loop in classic templates, once
	 * per request and only when the main query has products. Shortcode loops,
	 * related products and other loops are not marked; on an empty archive
	 * WooCommerce prints no list, so nothing is marked and other lists keep their
	 * own page links.
	 *
	 * Page builders that print the archive with a shortcode-style loop (for
	 * example Elementor Pro "Archive Products" or the Divi Shop module) can
	 * opt in with the cfisfw_mark_loop filter.
	 *
	 * @param string $html Opening markup of the product list.
	 * @return string
	 */
	public static function mark_main_loop( $html ) {
		if ( self::$marked || ! self::is_active_here() ) {
			return $html;
		}
		$is_main = ! wc_get_loop_prop( 'is_shortcode' ) && '' === (string) wc_get_loop_prop( 'name' ) && is_main_query();
		/**
		 * Whether this product loop is the archive's own product list, the one
		 * that gets infinite scrolling. Only one list is marked per page.
		 *
		 * @param bool   $is_main True for the main loop of a classic template.
		 * @param string $html    Opening markup of the product list.
		 */
		if ( ! apply_filters( 'cfisfw_mark_loop', $is_main, $html ) ) {
			return $html;
		}
		global $wp_query;
		if ( ! ( $wp_query instanceof WP_Query ) || 0 === (int) $wp_query->post_count ) {
			return $html;
		}
		self::$marked = true;
		return self::add_main_marker( $html );
	}

	/**
	 * After a paginated shop page was shown: remember whether its product list
	 * could be marked. When it could not (a page builder or a theme with its own
	 * product grid), the plugin cannot add anything there and the normal page
	 * links stay; the admin notice below says so. Written only when it changes.
	 */
	public static function note_unmarked() {
		if ( ! self::is_active_here() ) {
			return;
		}
		global $wp_query;
		if ( ! ( $wp_query instanceof WP_Query ) || (int) $wp_query->max_num_pages < 2 ) {
			return;
		}
		$seen = get_transient( 'cfisfw_unmarked' );
		if ( self::$marked ) {
			if ( false !== $seen ) {
				delete_transient( 'cfisfw_unmarked' );
			}
			return;
		}
		if ( false === $seen ) {
			set_transient( 'cfisfw_unmarked', esc_url_raw( get_pagenum_link( 1, false ) ), WEEK_IN_SECONDS );
		}
	}

	/**
	 * Tell the shop manager, on the Plugins screen and on the settings page, when
	 * the product list of a shop page could not be found.
	 */
	public static function unmarked_notice() {
		if ( ! current_user_can( 'manage_woocommerce' ) || ! function_exists( 'get_current_screen' ) ) {
			return;
		}
		$screen = get_current_screen();
		if ( ! $screen || ( 'plugins' !== $screen->id && false === strpos( (string) $screen->id, CFISFW_Plugin::MENU_SLUG ) ) ) {
			return;
		}
		$url = get_transient( 'cfisfw_unmarked' );
		if ( ! $url || '1' !== (string) self::settings()['enabled'] ) {
			return;
		}
		$link = '<a href="' . esc_url( $url ) . '">' . esc_html( $url ) . '</a>';
		echo '<div class="notice notice-warning"><p>';
		printf(
			/* translators: %s: link to the shop page. */
			esc_html__( 'Collection Flow could not find the product list on %s, so the normal page links are shown there. This happens when the shop page is built with a page builder (for example Elementor Pro or Divi) or with a theme that prints its own product grid. See "Does it work with my theme?" in the documentation.', 'collection-flow-infinite-scroll-for-woocommerce' ),
			$link // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_url() and esc_html() above.
		);
		echo '</p></div>';
	}

	/**
	 * Default settings.
	 *
	 * @return array
	 */
	public static function defaults() {
		return array(
			'enabled'     => '1',
			'mode'        => 'auto',
			'threshold'   => 400,
			'show_count'  => '1',
			'back_to_top' => '1',
		);
	}

	/**
	 * Current settings merged with defaults.
	 *
	 * @return array
	 */
	public static function settings() {
		$saved    = get_option( 'cfisfw_settings', array() );
		$defaults = self::defaults();
		/**
		 * The saved settings, merged with the defaults (for example to change a
		 * setting per page or per language from code).
		 *
		 * @param array $settings Settings.
		 */
		$settings = (array) apply_filters( 'cfisfw_settings', wp_parse_args( is_array( $saved ) ? $saved : array(), $defaults ) );
		return wp_parse_args( $settings, $defaults );
	}

	/**
	 * Register the settings, section and fields.
	 */
	public static function register_settings() {
		register_setting(
			'cfisfw_settings',
			'cfisfw_settings',
			array(
				'type'              => 'array',
				'sanitize_callback' => array( __CLASS__, 'sanitize' ),
				'default'           => self::defaults(),
			)
		);

		$page = CFISFW_Plugin::MENU_SLUG;

		add_settings_section( 'cfisfw_main', __( 'Infinite scroll', 'collection-flow-infinite-scroll-for-woocommerce' ), '__return_false', $page );

		$fields = array(
			array( 'enabled', __( 'Enable on shop and category pages', 'collection-flow-infinite-scroll-for-woocommerce' ), 'checkbox', 'cfisfw_main' ),
			array( 'mode', __( 'Loading mode', 'collection-flow-infinite-scroll-for-woocommerce' ), 'mode', 'cfisfw_main' ),
			array( 'threshold', __( 'Distance from the bottom that triggers loading (px)', 'collection-flow-infinite-scroll-for-woocommerce' ), 'number', 'cfisfw_main' ),
			array( 'show_count', __( 'Show the product counter', 'collection-flow-infinite-scroll-for-woocommerce' ), 'checkbox', 'cfisfw_main' ),
			array( 'back_to_top', __( 'Show a "Back to top" button', 'collection-flow-infinite-scroll-for-woocommerce' ), 'checkbox', 'cfisfw_main' ),
		);

		foreach ( $fields as $field ) {
			add_settings_field(
				'cfisfw_' . $field[0],
				$field[1],
				array( __CLASS__, 'render_field' ),
				$page,
				$field[3],
				array(
					'key'       => $field[0],
					'type'      => $field[2],
					'label_for' => 'cfisfw_' . $field[0],
				)
			);
		}
	}

	/**
	 * Register the "delete data when the plugin is deleted" setting (off by
	 * default; read by cfisfw_uninstall_cleanup()). It has its own option, so
	 * it is shown and saved the same way in every edition.
	 */
	public static function register_data_setting() {
		register_setting(
			'cfisfw_settings',
			'cfisfw_delete_data',
			array(
				'type'              => 'string',
				'sanitize_callback' => array( __CLASS__, 'sanitize_delete_data' ),
				'default'           => '0',
			)
		);
		add_settings_section( 'cfisfw_data', __( 'Plugin data', 'collection-flow-infinite-scroll-for-woocommerce' ), '__return_false', CFISFW_Plugin::MENU_SLUG );
		add_settings_field(
			'cfisfw_delete_data',
			__( 'Delete all plugin data when the plugin is deleted', 'collection-flow-infinite-scroll-for-woocommerce' ),
			array( __CLASS__, 'render_delete_data' ),
			CFISFW_Plugin::MENU_SLUG,
			'cfisfw_data',
			array( 'label_for' => 'cfisfw_delete_data' )
		);
	}

	/**
	 * "Check my theme": a button on the settings page that opens the shop page in
	 * the background and says in plain words what the plugin finds there.
	 */
	public static function register_check_section() {
		add_settings_section( 'cfisfw_check', __( 'Check my theme', 'collection-flow-infinite-scroll-for-woocommerce' ), array( __CLASS__, 'render_check' ), CFISFW_Plugin::MENU_SLUG );
	}

	/**
	 * Render the "Check my theme" button and its result area.
	 */
	public static function render_check() {
		echo '<p>' . esc_html__( 'Opens your shop page in the background and checks that the plugin finds the product list, its page links and the link to the next page.', 'collection-flow-infinite-scroll-for-woocommerce' ) . '</p>';
		echo '<p><button type="button" class="button" id="cfisfw-check">' . esc_html__( 'Check my theme', 'collection-flow-infinite-scroll-for-woocommerce' ) . '</button></p>';
		echo '<div id="cfisfw-check-result" role="status" aria-live="polite"></div>';
	}

	/**
	 * Sanitize the "delete data" setting.
	 *
	 * @param mixed $value Raw value.
	 * @return string '1' or '0'.
	 */
	public static function sanitize_delete_data( $value ) {
		return ( '1' === (string) $value ) ? '1' : '0';
	}

	/**
	 * Render the "delete data" checkbox.
	 */
	public static function render_delete_data() {
		printf(
			'<input type="hidden" name="cfisfw_delete_data" value="0" /><input type="checkbox" id="cfisfw_delete_data" name="cfisfw_delete_data" value="1" aria-describedby="cfisfw_delete_data_help" %s />',
			checked( '1', (string) get_option( 'cfisfw_delete_data', '0' ), false )
		);
		echo '<p class="description" id="cfisfw_delete_data_help">' . esc_html__( 'Off by default. When ticked, deleting the plugin on the Plugins screen also deletes its settings. When unticked, the settings are kept for a later reinstall. Products, orders and your theme are never changed.', 'collection-flow-infinite-scroll-for-woocommerce' ) . '</p>';
	}

	/**
	 * Render one settings field.
	 *
	 * @param array $args Field arguments.
	 */
	public static function render_field( $args ) {
		$settings = self::settings();
		$key      = $args['key'];
		$name     = 'cfisfw_settings[' . $key . ']';
		$value    = $settings[ $key ];

		$id       = 'cfisfw_' . $key;
		$help     = array(
			'threshold'   => __( 'How close to the end of the product list the visitor must scroll before the next page loads.', 'collection-flow-infinite-scroll-for-woocommerce' ),
			'show_count'  => __( 'Below the products, for example "Showing 24 of 96 products", updated as pages are added.', 'collection-flow-infinite-scroll-for-woocommerce' ),
			'back_to_top' => __( 'A small button in the corner after the visitor has scrolled down a long list.', 'collection-flow-infinite-scroll-for-woocommerce' ),
		);
		$described = isset( $help[ $key ] ) ? ' aria-describedby="' . esc_attr( $id . '_help' ) . '"' : '';

		switch ( $args['type'] ) {
			case 'checkbox':
				printf( '<input type="hidden" name="%1$s" value="0" /><input type="checkbox" id="%2$s" name="%1$s" value="1" %3$s%4$s />', esc_attr( $name ), esc_attr( $id ), checked( '1', (string) $value, false ), $described ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- $described is escaped above.
				break;
			case 'mode':
				$modes = array(
					'auto'   => __( 'Automatic while scrolling', 'collection-flow-infinite-scroll-for-woocommerce' ),
					'button' => __( '"Load more" button', 'collection-flow-infinite-scroll-for-woocommerce' ),
				);
				echo '<select id="' . esc_attr( $id ) . '" name="' . esc_attr( $name ) . '">';
				foreach ( $modes as $mode => $label ) {
					printf( '<option value="%s" %s>%s</option>', esc_attr( $mode ), selected( $value, $mode, false ), esc_html( $label ) );
				}
				echo '</select>';
				break;
			case 'number':
				printf( '<input type="number" min="0" step="1" class="small-text" id="%s" name="%s" value="%d"%s />', esc_attr( $id ), esc_attr( $name ), (int) $value, $described ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- $described is escaped above.
				break;
			default:
				printf( '<input type="text" class="regular-text" id="%s" name="%s" value="%s" />', esc_attr( $id ), esc_attr( $name ), esc_attr( $value ) );
		}
		if ( isset( $help[ $key ] ) ) {
			echo '<p class="description" id="' . esc_attr( $id . '_help' ) . '">' . esc_html( $help[ $key ] ) . '</p>';
		}
	}

	/**
	 * Sanitize the settings array.
	 *
	 * @param mixed $input Raw input.
	 * @return array
	 */
	public static function sanitize( $input ) {
		$defaults = self::defaults();
		$input    = is_array( $input ) ? $input : array();
		$clean    = array();

		$clean['enabled'] = empty( $input['enabled'] ) ? '0' : '1';
		// Checkboxes on by default: the form always sends them; a missing one keeps its default.
		foreach ( array( 'show_count', 'back_to_top' ) as $key ) {
			$clean[ $key ] = ( ! isset( $input[ $key ] ) || ! empty( $input[ $key ] ) ) ? '1' : '0';
		}
		$clean['mode']      = ( isset( $input['mode'] ) && 'button' === $input['mode'] ) ? 'button' : 'auto';
		$clean['threshold'] = isset( $input['threshold'] ) ? absint( $input['threshold'] ) : $defaults['threshold'];

		return $clean;
	}

	/**
	 * Settings page: check the CSS selector fields in the browser before saving,
	 * so a selector that cannot work is not saved by mistake.
	 *
	 * @param string $hook Admin page hook suffix.
	 */
	public static function admin_assets( $hook ) {
		if ( false === strpos( (string) $hook, CFISFW_Plugin::MENU_SLUG ) ) {
			return;
		}
		$settings = self::settings();
		wp_enqueue_script( 'cfisfw-admin-check', CFISFW_URL . 'assets/js/admin-check.js', array(), CFISFW_VERSION, true );
		$check = array(
			'shop'       => esc_url_raw( wc_get_page_permalink( 'shop' ) ),
			'container'  => 'ul.products, .wc-block-product-template',
			'item'       => 'li.product',
			'pagination' => '.woocommerce-pagination, .wp-block-query-pagination',
			'next'       => '.woocommerce-pagination a.next, a.wp-block-query-pagination-next',
			'enabled'    => '1' === (string) $settings['enabled'],
			'i18n'       => array(
				'running'    => __( 'Checking your shop page…', 'collection-flow-infinite-scroll-for-woocommerce' ),
				'failed'     => __( 'The shop page could not be opened.', 'collection-flow-infinite-scroll-for-woocommerce' ),
				'disabled'   => __( 'Infinite scroll is turned off: tick "Enable on shop and category pages" and save, then check again.', 'collection-flow-infinite-scroll-for-woocommerce' ),
				'noScript'   => __( 'The plugin\'s script is not on the shop page. A caching or optimisation plugin may serve an old copy of the page: clear its cache.', 'collection-flow-infinite-scroll-for-woocommerce' ),
				/* translators: %d: number of products found. */
				'list'       => __( 'Product list found (products on the first page: %d).', 'collection-flow-infinite-scroll-for-woocommerce' ),
				'noList'     => __( 'The product list of the shop page was not found. The normal page links are kept.', 'collection-flow-infinite-scroll-for-woocommerce' ),
				'builder'    => __( 'The shop page seems to be built with a page builder. The Pro version can add infinite scroll to a page builder\'s product grid.', 'collection-flow-infinite-scroll-for-woocommerce' ),
				'pagination' => __( 'Page links found.', 'collection-flow-infinite-scroll-for-woocommerce' ),
				'noPages'    => __( 'No page links: all products fit on one page, so there is nothing to load. Add products or show fewer per page to see infinite scroll.', 'collection-flow-infinite-scroll-for-woocommerce' ),
				'next'       => __( 'Link to the next page found. Infinite scroll works on this page.', 'collection-flow-infinite-scroll-for-woocommerce' ),
				'noNext'     => __( 'Page links found, but no link to the next page. Your theme may use its own page links.', 'collection-flow-infinite-scroll-for-woocommerce' ),
			),
		);
		wp_localize_script( 'cfisfw-admin-check', 'cfisfwCheck', $check );
	}

	/**
	 * Enqueue the front-end assets on product archives.
	 */
	public static function enqueue() {
		if ( ! self::is_active_here() ) {
			return;
		}
		$settings = self::settings();
		global $wp_query;
		$total = ( $wp_query instanceof WP_Query ) ? (int) $wp_query->found_posts : 0;

		wp_enqueue_style( 'cfisfw-infinite-scroll', CFISFW_URL . 'assets/css/infinite-scroll.css', array(), CFISFW_VERSION );
		wp_enqueue_script( 'cfisfw-infinite-scroll', CFISFW_URL . 'assets/js/infinite-scroll.js', array(), CFISFW_VERSION, true );
		$config = array(
			'mode'       => $settings['mode'],
			'threshold'  => (int) $settings['threshold'],
			'container'  => 'ul.products, .wc-block-product-template',
			'item'       => 'li.product',
			'pagination' => '.woocommerce-pagination, .wp-block-query-pagination',
			'next'       => '.woocommerce-pagination a.next, a.wp-block-query-pagination-next',
			'count'      => '1' === (string) $settings['show_count'],
			'top'        => '1' === (string) $settings['back_to_top'],
			'total'      => $total,
			/**
			 * Seconds to wait for a page before showing the error and the retry button.
			 *
			 * @param int $seconds Default 30.
			 */
			'timeout'    => max( 5, (int) apply_filters( 'cfisfw_timeout', 30 ) ),
			// Block themes: "Add to cart" on the products added by the script (see the script).
			'cart'       => array(
				'url'   => esc_url_raw( rest_url( 'wc/store/v1/cart/add-item' ) ),
				'nonce' => wp_create_nonce( 'wc_store_api' ),
			),
			'i18n'       => array(
				'button'   => __( 'Load more products', 'collection-flow-infinite-scroll-for-woocommerce' ),
				'loading'  => __( 'Loading…', 'collection-flow-infinite-scroll-for-woocommerce' ),
				'end'      => __( 'You have seen all products.', 'collection-flow-infinite-scroll-for-woocommerce' ),
				'stopped'  => __( 'More products cannot be added on this page.', 'collection-flow-infinite-scroll-for-woocommerce' ),
				'native'   => __( 'Open the next page', 'collection-flow-infinite-scroll-for-woocommerce' ),
				'error'    => __( 'Could not load more products. Try again.', 'collection-flow-infinite-scroll-for-woocommerce' ),
				/* translators: %d: number of products just added to the list. */
				'added'    => _n( '%d product added', '%d products added', 1, 'collection-flow-infinite-scroll-for-woocommerce' ),
				/* translators: %d: number of products just added to the list. */
				'addedN'   => _n( '%d product added', '%d products added', 2, 'collection-flow-infinite-scroll-for-woocommerce' ),
				'previous' => __( 'Show previous products', 'collection-flow-infinite-scroll-for-woocommerce' ),
				/* translators: 1: number of products shown, 2: number of products in the shop or category. */
				'count'    => _n( 'Showing %1$d of %2$d product', 'Showing %1$d of %2$d products', max( 1, $total ), 'collection-flow-infinite-scroll-for-woocommerce' ),
				'top'      => __( 'Back to top', 'collection-flow-infinite-scroll-for-woocommerce' ),
			),
		);
		wp_localize_script( 'cfisfw-infinite-scroll', 'cfisfwConfig', $config );
	}
}
