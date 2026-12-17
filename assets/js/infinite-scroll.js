/* Collection Flow – infinite scroll for WooCommerce product archives. */
( function () {
	'use strict';

	var cfg = window.cfisfwConfig;
	if ( ! cfg || ! window.fetch || ! window.DOMParser || ! window.URL ) {
		return;
	}

	// wp_localize_script() turns every value into a string ("400", "1", ""): read them as numbers and booleans.
	cfg.threshold = parseInt( cfg.threshold, 10 ) || 0;
	cfg.total = parseInt( cfg.total, 10 ) || 0;
	cfg.count = cfg.count === true || cfg.count === 1 || cfg.count === '1';
	cfg.top = cfg.top === true || cfg.top === 1 || cfg.top === '1';
	cfg.i18n.addedN = cfg.i18n.addedN || cfg.i18n.added;

	var reducedMotion = !! ( window.matchMedia && window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches );


	// Every element that is a list of items, ours or another loop's (Query Loop blocks list posts).
	var LISTS = cfg.container + ', .wp-block-post-template';

	// Set by the plugin (or by a theme) on the archive's own product list or its block.
	var MAIN = '[data-cfisfw-main]';

	// "Previous page" links of the classic and block paginations.
	var PREV = 'a.prev, a.wp-block-query-pagination-previous';

	// The address this script wrote with the address bar option (not a navigation by someone else).
	var ownHref = '';

	// A page that has not answered after this long counts as failed (error and retry).
	var TIMEOUT = ( parseInt( cfg.timeout, 10 ) || 30 ) * 1000;

	function each( list, fn ) {
		Array.prototype.forEach.call( list, fn );
	}

	/** Whether a CSS selector can be used (a wrong one in the settings would make every query throw). */
	function validSelector( selector ) {
		try {
			document.createDocumentFragment().querySelector( selector );
			return true;
		} catch ( err ) {
			return false;
		}
	}

	/** The URL without its #fragment, so the same page is always written the same way. */
	function pageKey( url ) {
		var u = new URL( url, document.baseURI );
		u.hash = '';
		return u.href;
	}

	/**
	 * Run a step that is not part of loading the page itself (another script's
	 * listener, a browser API) once the new products are in place. If it throws,
	 * the error goes to the console and the load still counts as a success: the
	 * products and the pagination are already updated.
	 */
	function afterAppend( label, fn ) {
		try {
			fn();
		} catch ( err ) {
			logError( label, err );
		}
	}

	function logError( label, err ) {
		if ( window.console && window.console.error ) {
			window.console.error( 'Collection Flow: ' + label + ' failed after the products were added; the products are shown and loading continues.', err );
		}
	}

	function sameOrigin( url ) {
		return new URL( url, document.baseURI ).origin === window.location.origin;
	}

	/**
	 * The archive's own product list in a document, or null. Only a positive mark
	 * counts: data-cfisfw-main on the list itself (set by the plugin on the main
	 * loop's list in classic templates and on the product template of the Product
	 * Collection block that inherits the archive query, or added by a theme), or
	 * inside the list (when a custom container selector wraps the marked list).
	 * Without a mark there is no main list: an empty archive has none, and another
	 * product grid on the page never takes its place. Two marks that name
	 * different lists are ambiguous: null as well.
	 */
	function mainList( root ) {
		var found = [];
		each( root.querySelectorAll( MAIN ), function ( mark ) {
			var list = mark.matches( cfg.container ) ? mark : ( mark.parentElement && mark.parentElement.closest( cfg.container ) );
			if ( list && found.indexOf( list ) === -1 ) {
				found.push( list );
			}
		} );
		return found.length === 1 ? found[ 0 ] : null;
	}

	/**
	 * Identity of a list that survives a page load: the tag, id and classes of the
	 * list and of its three closest ancestors. Classes that WordPress numbers per
	 * request (wp-container-…, wp-elements-…) are left out.
	 */
	function signature( el ) {
		var parts = [];
		for ( var node = el; parts.length < 4 && node && node.tagName && node.tagName !== 'BODY' && node.tagName !== 'HTML'; node = node.parentElement ) {
			parts.push( {
				tag: node.tagName,
				id: node.id || '',
				classes: Array.prototype.filter.call( node.classList, function ( c ) {
					return ! /^wp-(container|elements|block-[a-z-]+-is-layout)-|^is-layout-/.test( c );
				} ),
			} );
		}
		return parts;
	}

	/**
	 * Whether a list in a fetched page (served markup) has the identity of ours.
	 * Same tags and ids, and every class of the served markup is still on our
	 * list: scripts that add classes after the page loads (masonry, animations,
	 * delayed JavaScript) no longer make the next pages be refused.
	 */
	function sameIdentity( fetched, ours ) {
		if ( fetched.length !== ours.length ) {
			return false;
		}
		return fetched.every( function ( part, i ) {
			return part.tag === ours[ i ].tag && part.id === ours[ i ].id && part.classes.every( function ( c ) {
				return ours[ i ].classes.indexOf( c ) !== -1;
			} );
		} );
	}

	/** The product id of an item (WordPress puts a post-123 class on it), or ''. */
	function productId( item ) {
		var m = /(?:^|\s)post-(\d+)(?:\s|$)/.exec( item.className || '' );
		return m ? m[ 1 ] : '';
	}

	/**
	 * Images of a loaded page are set up for the top of a page: WordPress leaves
	 * the first ones without lazy loading and may give one fetchpriority="high".
	 * Appended below the list, they are lazy-loaded like the rest. Done in the
	 * fetched document, before the images are put in the page.
	 */
	function lazyImages( item ) {
		each( item.querySelectorAll( 'img' ), function ( img ) {
			img.removeAttribute( 'fetchpriority' );
			if ( img.getAttribute( 'loading' ) !== 'lazy' ) {
				img.setAttribute( 'loading', 'lazy' );
			}
		} );
	}

	/** The numbers in a text, and the text around them. */
	function numbers( text ) {
		return {
			values: ( text.match( /\d+/g ) || [] ).map( Number ),
			rest: text.replace( /\d+/g, '#' ),
		};
	}

	/** The smallest ancestor of el that contains a list: the loop el belongs to. Returns the lists in it. */
	function ownerLists( el ) {
		for ( var scope = el.parentElement; scope; scope = scope.parentElement ) {
			var lists = scope.querySelectorAll( LISTS );
			if ( lists.length ) {
				return lists;
			}
		}
		return [];
	}

	/**
	 * The pagination that belongs to a list. Starting from the list, take the
	 * closest ancestor that contains a pagination wrapper; keep the wrappers whose
	 * own loop is this list and no other. Their next links must all point to one URL.
	 * Returns { found: false } when no wrapper belongs to the list,
	 * { found: true, wrappers, next } (next is '' on the last page),
	 * or null when the markup is ambiguous.
	 */
	function paginationOf( container, base ) {
		for ( var scope = container.parentElement; scope; scope = scope.parentElement ) {
			var wrappers = scope.querySelectorAll( cfg.pagination );
			if ( ! wrappers.length ) {
				continue;
			}
			var owned = Array.prototype.filter.call( wrappers, function ( w ) {
				var lists = ownerLists( w );
				return lists.length === 1 && lists[ 0 ] === container;
			} );
			if ( ! owned.length ) {
				return { found: false };
			}
			var urls = {};
			owned.forEach( function ( w ) {
				each( w.querySelectorAll( cfg.next ), function ( a ) {
					if ( a.getAttribute( 'href' ) ) {
						urls[ pageKey( new URL( a.getAttribute( 'href' ), base ).href ) ] = true;
					}
				} );
			} );
			var keys = Object.keys( urls );
			if ( keys.length > 1 ) {
				return null;
			}
			var prev = '';
			owned.forEach( function ( w ) {
				var a = w.querySelector( PREV );
				if ( ! prev && a && a.getAttribute( 'href' ) ) {
					prev = pageKey( new URL( a.getAttribute( 'href' ), base ).href );
				}
			} );
			return { found: true, wrappers: owned, next: keys[ 0 ] || '', prev: prev };
		}
		return { found: false };
	}

	/**
	 * On the current page: the archive's own product list, identified by its mark
	 * before looking at any next link, so another paginated list can never take its
	 * place (on an empty archive, on the archive's last page, or anywhere else). The
	 * list is enhanced only when it owns its pagination and that pagination has a
	 * next link. Returns null otherwise, and every list keeps the theme's page links.
	 */
	function findLoop() {
		var container = mainList( document );
		if ( ! container ) {
			return null;
		}
		var pag = paginationOf( container, document.baseURI );
		if ( ! pag || ! pag.found || ! pag.next ) {
			return null;
		}
		return { container: container, pagination: pag, signature: signature( container ) };
	}

	/**
	 * In a fetched page: the archive's own list, found by the same mark and with the
	 * same identity as ours, and the pagination that belongs to it. Relative links
	 * are read against base, the URL the page was finally served from. Returns null
	 * when the page cannot be trusted: nothing is appended then.
	 */
	function findInPage( doc, loop, base ) {
		var list = mainList( doc );
		if ( ! list || ! sameIdentity( signature( list ), loop.signature ) ) {
			return null;
		}
		var pag = paginationOf( list, base );
		if ( ! pag || ! pag.found ) {
			return null;
		}
		var items = list.querySelectorAll( cfg.item );
		if ( ! items.length ) {
			return null;
		}
		var count = doc.querySelector( '.woocommerce-result-count' );
		return { items: items, next: pag.next, prev: pag.prev, count: count ? count.textContent : '' };
	}


	/** Fetch a page: { html, url } (url: where it was finally served from, after any redirect). */
	function request( url ) {
		// A page that does not answer in time counts as failed: error and retry.
		var abort = window.AbortController ? new window.AbortController() : null;
		var timer = abort ? window.setTimeout( function () {
			abort.abort();
		}, TIMEOUT ) : 0;
		return fetch( url, abort ? { credentials: 'same-origin', signal: abort.signal } : { credentials: 'same-origin' } )
			.then( function ( response ) {
				if ( ! response.ok ) {
					throw new Error( 'HTTP ' + response.status );
				}
				var served = response.url || url;
				return response.text().then( function ( html ) {
					return { html: html, url: served };
				} );
			} )
			.then(
				function ( res ) {
					window.clearTimeout( timer );
					return res;
				},
				function ( err ) {
					window.clearTimeout( timer );
					throw err;
				}
			);
	}

	/**
	 * Lazy-load plugins that use the vanilla-lazyload library (WP Rocket,
	 * Perfmatters and others) only watch the images that were on the page at
	 * first: ask them to look again after products were added.
	 */
	function lazyRefresh() {
		afterAppend( 'the lazy-load refresh', function () {
			if ( window.lazyLoadInstance && typeof window.lazyLoadInstance.update === 'function' ) {
				window.lazyLoadInstance.update();
			}
		} );
	}


	/**
	 * "Back to top" button, in the corner once the visitor has scrolled down
	 * two screens. Created once per page.
	 */
	var topButton = null;
	function backToTop() {
		if ( topButton || ! cfg.top || ! cfg.i18n.top ) {
			return;
		}
		topButton = document.createElement( 'button' );
		topButton.type = 'button';
		topButton.className = 'cfisfw-top';
		topButton.setAttribute( 'aria-label', cfg.i18n.top );
		topButton.title = cfg.i18n.top;
		topButton.innerHTML = '<span aria-hidden="true">&uarr;</span>';
		topButton.hidden = true;
		topButton.addEventListener( 'click', function () {
			window.scrollTo( { top: 0, behavior: reducedMotion ? 'auto' : 'smooth' } );
			// Keyboard focus goes back to the top of the page with the view.
			var target = document.querySelector( 'main' ) || document.body;
			if ( ! target.hasAttribute( 'tabindex' ) ) {
				target.setAttribute( 'tabindex', '-1' );
			}
			target.focus( { preventScroll: true } );
		} );
		document.body.appendChild( topButton );
		var queued = false;
		function update() {
			queued = false;
			topButton.hidden = ( window.scrollY || window.pageYOffset ) < window.innerHeight * 2;
		}
		window.addEventListener(
			'scroll',
			function () {
				if ( ! queued ) {
					queued = true;
					( window.requestAnimationFrame || window.setTimeout )( update );
				}
			},
			{ passive: true }
		);
		update();
	}

	function init( firstBoot ) {
		var loop = findLoop();
		if ( ! loop ) {
			return;
		}
		var container = loop.container;
		var dead = false; // Set when the list is replaced (filters without page reload): nothing more is done here.
		var appended = []; // Every product this script added to the list.
		var visited = {};
		visited[ pageKey( window.location.href ) ] = true;

		var nextUrl = loop.pagination.next;
		if ( visited[ nextUrl ] || ! sameOrigin( nextUrl ) ) {
			return; // The next link points to this very page or to another site: leave the native links.
		}
		var prevUrl = loop.pagination.prev && sameOrigin( loop.pagination.prev ) ? loop.pagination.prev : '';
		var loading = false;
		var observer = null;
		var finished = false; // A validated last page was loaded.

		// Hide this loop's pagination only; it stays in the DOM as a no-JS fallback.
		loop.pagination.wrappers.forEach( function ( el ) {
			el.classList.add( 'cfisfw-hidden' );
		} );

		var wrap = document.createElement( 'div' );
		wrap.className = 'cfisfw-controls';

		// Visible messages (loading, error, end of list), read out politely.
		var status = document.createElement( 'p' );
		status.className = 'cfisfw-status';
		status.setAttribute( 'role', 'status' );

		// Result of each loaded page for screen readers ("Products added: 4").
		var announcer = document.createElement( 'p' );
		announcer.className = 'cfisfw-announce';
		announcer.setAttribute( 'role', 'status' );

		var button = document.createElement( 'button' );
		button.type = 'button';
		// "wp-element-button": block themes give it their own button style (theme.json).
		button.className = 'button wp-element-button cfisfw-button';
		button.textContent = cfg.i18n.button;
		button.addEventListener( 'click', function () {
			load( true );
		} );

		// Way out when a page cannot be used here: open it as a normal page.
		var native = document.createElement( 'a' );
		native.className = 'cfisfw-native';
		native.textContent = cfg.i18n.native;
		native.hidden = true;

		var sentinel = document.createElement( 'div' );
		sentinel.className = 'cfisfw-sentinel';

		// "Showing 8 of 24 products", when the shop told us the total.
		var counter = null;
		if ( cfg.count && cfg.total > 0 && cfg.i18n.count ) {
			counter = document.createElement( 'p' );
			counter.className = 'cfisfw-count';
		}

		var progress = null;
		if ( counter ) {
			wrap.appendChild( counter );
		}
		wrap.appendChild( status );
		wrap.appendChild( announcer );
		wrap.appendChild( button );
		wrap.appendChild( native );
		wrap.appendChild( sentinel );
		container.parentNode.insertBefore( wrap, container.nextSibling );

		// Opened on a later page (/page/3/: a search result, a shared link, the
		// address bar option): the page links are hidden, so offer the earlier products.
		// With the "Load previous products" option (Pro) a button adds them above; otherwise a link opens the previous page.
		var prevWrap = null;
		var prevControl = null;
		if ( prevUrl ) {
			prevWrap = document.createElement( 'p' );
			prevWrap.className = 'cfisfw-prev';
{
				prevControl = document.createElement( 'a' );
				prevControl.href = prevUrl;
				prevControl.textContent = cfg.i18n.previous;
			}
			prevWrap.appendChild( prevControl );
			container.parentNode.insertBefore( prevWrap, container );
		}

		// "Showing 1–4 of 24 results" as served with this page, kept to update it as pages are added.
		var resultCounts = Array.prototype.filter.call( document.querySelectorAll( '.woocommerce-result-count' ), function ( el ) {
			return ! el.children.length && ! container.contains( el );
		} );
		var firstCount = resultCounts.length ? numbers( resultCounts[ 0 ].textContent ) : null;
		var curCount = firstCount;

		/** The products in the list. */
		function items() {
			return Array.prototype.filter.call( container.children, function ( el ) {
				return el.matches( cfg.item );
			} );
		}

		function updateCounter() {
			if ( counter ) {
				var number = Math.min( items().length, cfg.total );
				counter.textContent = cfg.i18n.count.replace( '%1$d', String( number ) ).replace( '%2$d', String( cfg.total ) );
				if ( progress ) { // Pro option.
					progress.firstChild.style.width = Math.round( ( 100 * number ) / cfg.total ) + '%';
				}
			}
		}

		/**
		 * Classic WooCommerce markup starts each row with class "first" and ends it
		 * with "last", counted page by page; its CSS clears the float on "first".
		 * When the products per page are not a multiple of the columns, appended
		 * pages would leave gaps: count again over the whole list.
		 */
		function fixRows() {
			var m = /(?:^|\s)columns-(\d+)(?:\s|$)/.exec( container.className );
			var cols = m ? parseInt( m[ 1 ], 10 ) : 0;
			var list = items();
			var marked = list.some( function ( el ) {
				return el.classList.contains( 'first' ) || el.classList.contains( 'last' );
			} );
			if ( cols < 1 || ! marked ) {
				return;
			}
			list.forEach( function ( el, i ) {
				el.classList.toggle( 'first', i % cols === 0 );
				el.classList.toggle( 'last', i % cols === cols - 1 );
			} );
		}

		/**
		 * "Showing 5–8 of 24 results" from the loaded page becomes "Showing 1–8 of
		 * 24 results": the first number shown on this page is kept. Only when the
		 * texts have the same wording and the numbers are clear; otherwise the
		 * count is left as it is.
		 */
		function updateResultCount( text, before ) {
			if ( ! curCount || ! text ) {
				return;
			}
			var loaded = numbers( text );
			if ( loaded.rest !== curCount.rest || loaded.values.length !== curCount.values.length ) {
				return;
			}
			var changed = [];
			loaded.values.forEach( function ( v, i ) {
				if ( v !== curCount.values[ i ] ) {
					changed.push( i );
				}
			} );
			// The start and the end of the range change; the total does not.
			if ( changed.length !== 2 || loaded.values[ changed[ 0 ] ] === loaded.values[ changed[ 1 ] ] ) {
				return;
			}
			var start = loaded.values[ changed[ 0 ] ] < loaded.values[ changed[ 1 ] ] ? changed[ 0 ] : changed[ 1 ];
			var end = start === changed[ 0 ] ? changed[ 1 ] : changed[ 0 ];
			var values = loaded.values.slice();
			// Products added below keep the first number shown; products added above keep the last one.
			if ( before ) {
				values[ end ] = curCount.values[ end ];
			} else {
				values[ start ] = curCount.values[ start ];
			}
			var k = 0;
			var out = text.replace( /\d+/g, function () {
				return String( values[ k++ ] );
			} );
			resultCounts.forEach( function ( el ) {
				el.textContent = out;
			} );
			curCount = numbers( out );
		}

		function isAuto() {
			return cfg.mode === 'auto' && !! window.IntersectionObserver;
		}

		function stopObserving() {
			if ( observer ) {
				observer.disconnect();
				observer = null;
			}
		}


		/** Put new products in the page: lazy images, the fade-in, and the marker used for "Add to cart". */
		function adopt( item ) {
			lazyImages( item );
			var node = document.importNode( item, true );
			node.setAttribute( 'data-cfisfw-added', '1' );
			appended.push( node );
			return node;
		}

		/** The products of a loaded page that are not in the list yet. */
		function newItems( pageItems ) {
			var shownIds = {};
			items().forEach( function ( el ) {
				shownIds[ productId( el ) ] = true;
			} );
			return Array.prototype.filter.call( pageItems, function ( item ) {
				var id = productId( item );
				if ( id && shownIds[ id ] ) {
					return false;
				}
				shownIds[ id ] = true;
				return true;
			} );
		}


		/** Whether keyboard focus is on one of our controls (it would be lost if that control is hidden). */
		function focusInControls() {
			return !! ( document.activeElement && wrap.contains( document.activeElement ) );
		}

		/** Say something once; clearing first makes a repeated message be read again. */
		function announce( text ) {
			announcer.textContent = '';
			window.setTimeout( function () {
				announcer.textContent = text;
			}, 100 );
		}

		/**
		 * Focus the first product that was just added: a predictable place at the
		 * start of the new products, from where Tab goes on through them. The item
		 * gets tabindex="-1" only so it can take focus; it is not added to the tab order.
		 */
		function focusNewItem( item ) {
			if ( ! item.hasAttribute( 'tabindex' ) ) {
				item.setAttribute( 'tabindex', '-1' );
			}
			item.classList.add( 'cfisfw-focus-target' );
			item.focus();
		}

		/**
		 * After a failure, put focus where the visitor can act: the retry button if it
		 * is shown, otherwise the link that opens the page normally.
		 */
		function focusRecovery() {
			if ( ! button.hidden ) {
				button.focus();
			} else if ( ! native.hidden ) {
				native.focus();
			}
		}

		/** Stop here and offer the page itself, where the theme's own links work. */
		function giveUp( message, url ) {
			nextUrl = '';
			stopObserving();
			button.hidden = true;
			status.textContent = message;
			native.href = url;
			native.hidden = false;
		}

		function refreshControls() {
			if ( ! nextUrl ) {
				stopObserving();
				button.hidden = true;
				if ( finished ) {
					status.textContent = cfg.i18n.end;
				}
				return;
			}
			if ( isAuto() ) {
				button.hidden = true;
				// Observe again after every page: observe() reports the current
				// position at once, so if the sentinel is still in view (short
				// pages, tall screens) the next page loads without a new scroll.
				stopObserving();
				observer = new IntersectionObserver(
					function ( entries ) {
						if ( entries[ entries.length - 1 ].isIntersecting ) {
							load( false );
						}
					},
					{ rootMargin: '0px 0px ' + ( cfg.threshold || 0 ) + 'px 0px' }
				);
				observer.observe( sentinel );
			} else {
				button.hidden = false;
				stopObserving();
			}
		}

		/**
		 * Load the next page. byUser is true when the visitor pressed the button
		 * (mouse, Enter or Space). Focus moves only if, when the response arrives,
		 * it is still on the button that started the load or on another load
		 * control that the result may hide. If the visitor has moved elsewhere
		 * while the page was loading, focus stays where they put it. Automatic
		 * loads never move focus away from the rest of the page.
		 */
		function load( byUser ) {
			if ( loading || ! nextUrl ) {
				return Promise.resolve( false );
			}
			var requested = nextUrl;
			if ( visited[ requested ] || ! sameOrigin( requested ) ) {
				// Nothing is requested, so focus cannot have moved in the meantime.
				var onControl = byUser || focusInControls();
				giveUp( cfg.i18n.stopped, requested );
				if ( onControl ) {
					focusRecovery();
				}
				return Promise.resolve( false );
			}
			loading = true;
			// aria-disabled instead of disabled: a disabled button drops keyboard focus.
			button.setAttribute( 'aria-disabled', 'true' );
			native.hidden = true;
			status.textContent = cfg.i18n.loading;
			wrap.classList.add( 'cfisfw-loading' );
			container.setAttribute( 'aria-busy', 'true' );

			// Fetch and response checks failed: nothing was appended, show the error and retry.
			var networkError = false;
			// Products and pagination are updated: from here on the load is a success,
			// whatever another script does with the new products.
			var committed = false;
			var added = [];
			// Where focus is when the response arrives, read once before the result
			// changes any control (giveUp() and refreshControls() may hide them).
			var keepFocus = null;
			function noteFocus() {
				if ( keepFocus === null ) {
					keepFocus = focusInControls();
				}
			}

			var pending = null;
			return ( pending || request( requested ) )
				.then(
					function ( res ) {
						if ( dead ) {
							return;
						}
						noteFocus();
						var accepted = pageKey( res.url );
						if ( ! sameOrigin( accepted ) || visited[ accepted ] ) {
							// Redirected to another site or to a page already shown: append nothing.
							giveUp( cfg.i18n.stopped, requested );
							return;
						}
						var doc = new DOMParser().parseFromString( res.html, 'text/html' );
						var page = findInPage( doc, loop, accepted );
						if ( ! page ) {
							// Not the same archive, or its pagination cannot be identified: append nothing.
							giveUp( cfg.i18n.stopped, requested );
							return;
						}

						// Both the address asked for and the one that answered count as shown.
						visited[ requested ] = true;
						visited[ accepted ] = true;
						// A product already in the list (published or moved while the visitor
						// browses, random order) is not added a second time.
						newItems( page.items ).forEach( function ( item ) {
							var node = adopt( item );
							container.appendChild( node );
							added.push( node );
						} );
						fixRows();
						updateCounter();
						updateResultCount( page.count );

						if ( ! page.next ) {
							nextUrl = '';
							finished = true;
							status.textContent = '';
						} else if ( visited[ page.next ] ) {
							// The next link points back to a page already shown: stop instead of looping.
							giveUp( cfg.i18n.stopped, accepted );
						} else {
							nextUrl = page.next;
							status.textContent = '';
						}
						committed = true;

						// Each step below runs on its own: one that throws does not stop the
						// others, and the success UI and focus handling below still run.
						lazyRefresh();
						afterAppend( 'the cfisfw:loaded event', function () {
							document.dispatchEvent( new CustomEvent( 'cfisfw:loaded', { detail: { items: added, url: accepted, requestedUrl: requested, direction: 'next' } } ) );
						} );
						// Classic 'post-load' event, only when jQuery is on the page (the script does not load it).
						if ( window.jQuery ) {
							afterAppend( 'a post-load event handler', function () {
								window.jQuery( document.body ).trigger( 'post-load' );
							} );
						}
					},
					function () {
						// The request failed or the server answered with an error status.
						networkError = true;
					}
				)
				.catch( function ( err ) {
					if ( committed ) {
						// Should not happen (every step after the append is guarded), but a
						// late error must never turn products already shown into a failure.
						logError( 'a step', err );
						return;
					}
					// The page could not be read or checked: nothing was appended.
					networkError = true;
				} )
				.then( function () {
					if ( dead ) {
						return false;
					}
					noteFocus();
					loading = false;
					button.removeAttribute( 'aria-disabled' );
					wrap.classList.remove( 'cfisfw-loading' );
					container.removeAttribute( 'aria-busy' );
					if ( networkError ) {
						// Fall back to the button so the visitor can retry, or open the page normally.
						cfg.mode = 'button';
						refreshControls();
						status.textContent = cfg.i18n.error;
						native.href = requested;
						native.hidden = false;
						if ( keepFocus ) {
							focusRecovery();
						}
						return false;
					}
					var keepStatus = status.textContent;
					refreshControls();
					if ( keepStatus ) {
						status.textContent = keepStatus;
					}
					if ( added.length ) {
						// The end-of-list text is read out by the status line itself.
						announce( ( added.length === 1 ? cfg.i18n.added : cfg.i18n.addedN ).replace( '%d', String( added.length ) ) );
						// Only when focus is still on the load controls: the visitor's
						// press, or a control that has just been hidden.
						if ( keepFocus && ( byUser || button.hidden ) ) {
							focusNewItem( added[ 0 ] );
						}
					} else if ( keepFocus ) {
						// Nothing was added (giveUp): the button is gone, the native link is there.
						focusRecovery();
					}
					return committed;
				} );
		}


		/**
		 * Block themes: the "Add to cart" button of the Product Button block is
		 * run by the Interactivity API, which never starts on products added
		 * later. On the products we added, the click adds the product through the
		 * WooCommerce Store API instead, then tells the mini-cart to refresh. If
		 * that fails, the classic ?add-to-cart= link is opened, which also works.
		 */
		container.addEventListener( 'click', function ( event ) {
			var btn = event.target.closest ? event.target.closest( 'button[data-product_id]' ) : null;
			var block = btn && btn.closest( '[data-wp-interactive]' );
			var item = btn && btn.closest( '[data-cfisfw-added]' );
			if ( ! btn || ! block || ! item || ! container.contains( item ) || ! cfg.cart || ! /product-button/.test( block.getAttribute( 'data-wp-interactive' ) || '' ) ) {
				return;
			}
			// WooCommerce's classic add-to-cart script is on the page (another plugin loaded it): it handles the click.
			if ( window.wc_add_to_cart_params && window.jQuery && btn.classList.contains( 'ajax_add_to_cart' ) ) {
				return;
			}
			event.preventDefault();
			if ( btn.classList.contains( 'loading' ) ) {
				return;
			}
			var id = parseInt( btn.getAttribute( 'data-product_id' ), 10 );
			var quantity = 1;
			try {
				quantity = parseInt( JSON.parse( block.getAttribute( 'data-wp-context' ) || '{}' ).quantityToAdd, 10 ) || 1;
			} catch ( err ) {
				quantity = 1;
			}
			var fallback = function () {
				var url = new URL( window.location.href );
				url.searchParams.set( 'add-to-cart', String( id ) );
				if ( quantity > 1 ) {
					url.searchParams.set( 'quantity', String( quantity ) );
				}
				window.location.href = url.href;
			};
			btn.classList.add( 'loading' );
			btn.setAttribute( 'aria-disabled', 'true' );
			fetch( cfg.cart.url, {
				method: 'POST',
				credentials: 'same-origin',
				headers: { 'Content-Type': 'application/json', Nonce: cfg.cart.nonce },
				body: JSON.stringify( { id: id, quantity: quantity } ),
			} )
				.then( function ( response ) {
					var nonce = response.headers.get( 'Nonce' );
					if ( nonce ) {
						cfg.cart.nonce = nonce;
					}
					if ( ! response.ok ) {
						throw new Error( 'HTTP ' + response.status );
					}
					btn.classList.remove( 'loading' );
					btn.removeAttribute( 'aria-disabled' );
					btn.classList.add( 'added' );
					// The "View cart" link the block prints next to its button.
					each( block.querySelectorAll( '[hidden]' ), function ( el ) {
						if ( el.querySelector( 'a.added_to_cart' ) ) {
							el.hidden = false;
						}
					} );
					afterAppend( 'the mini-cart refresh', function () {
						// The Mini-Cart block (Interactivity API store, then the older React one) reloads the cart.
						window.dispatchEvent( new CustomEvent( 'wc-blocks_store_sync_required', { detail: { type: 'from_@wordpress/data' } } ) );
						document.body.dispatchEvent( new CustomEvent( 'wc-blocks_added_to_cart', { bubbles: true, cancelable: true } ) );
						if ( window.jQuery ) {
							window.jQuery( document.body ).trigger( 'added_to_cart', [ {}, '', window.jQuery( btn ) ] );
						}
					} );
				} )
				.catch( fallback );
		} );

		/** Products added with focus lose the focus outline once the visitor moves on. */
		container.addEventListener( 'focusout', function ( event ) {
			if ( event.target.classList && event.target.classList.contains( 'cfisfw-focus-target' ) ) {
				event.target.classList.remove( 'cfisfw-focus-target' );
			}
		} );

		updateCounter();
		refreshControls();


		return {
			/**
			 * Whether the list and its pagination are still the ones this script set
			 * up. Product filters and other navigation without a page reload replace
			 * them (or their content) in place.
			 */
			intact: function () {
				if ( ! document.contains( container ) || ! document.contains( wrap ) || mainList( document ) !== container ) {
					return false;
				}
				var pag = paginationOf( container, document.baseURI );
				return !! pag && pag.found && pag.next === loop.pagination.next && pag.wrappers.every( function ( w ) {
					return w.classList.contains( 'cfisfw-hidden' );
				} );
			},
			/** Undo everything; after a navigation, also remove the products of the previous list. */
			teardown: function ( navigated ) {
				dead = true;
				stopObserving();
				container.removeAttribute( 'aria-busy' );
				[ wrap, prevWrap ].forEach( function ( el ) {
					if ( el && el.parentNode ) {
						el.parentNode.removeChild( el );
					}
				} );
				loop.pagination.wrappers.forEach( function ( el ) {
					el.classList.remove( 'cfisfw-hidden' );
				} );
				if ( navigated ) {
					appended.forEach( function ( node ) {
						if ( node.parentNode ) {
							node.parentNode.removeChild( node );
						}
					} );
				}
			},
		};
	}

	var current = null;
	var lastHref = '';

	function boot( firstBoot ) {
		current = init( firstBoot ) || null;
		lastHref = pageKey( window.location.href );
		if ( current ) {
			backToTop();
		}
	}

	/**
	 * Block themes with client-side navigation (the Product Filters block, or a
	 * Product Collection that changes pages without a reload) replace the list
	 * without loading a new page. When that happens, start again from the new
	 * list and its own pagination, so no product of the previous list or of an
	 * unfiltered page is added. Classic pages always reload: nothing is watched.
	 */
	function watch() {
		if ( ! window.MutationObserver || ! document.querySelector( '[data-wp-router-region]' ) ) {
			return;
		}
		var timer = 0;
		function check() {
			timer = 0;
			var href = pageKey( window.location.href );
			var navigated = href !== lastHref && href !== ownHref;
			if ( ! navigated && ( ! current || current.intact() ) ) {
				return;
			}
			if ( current ) {
				current.teardown( navigated );
			}
			if ( navigated ) {
				// The total sent with the page belonged to the previous list: read the
				// new one from "Showing 1–4 of 7 results" (its largest number), or hide the counter.
				var count = document.querySelector( '.woocommerce-result-count' );
				var values = count ? numbers( count.textContent ).values : [];
				cfg.total = values.length ? Math.max.apply( Math, values ) : 0;
			}
			boot();
		}
		function later() {
			if ( ! timer ) {
				timer = window.setTimeout( check, 150 );
			}
		}
		new window.MutationObserver( later ).observe( document.body, { childList: true, subtree: true } );
		window.addEventListener( 'popstate', later );
	}

	/** Start, unless a CSS selector in the settings cannot be used: then the page links stay. */
	function start() {
		var bad = [ cfg.container, cfg.item, cfg.pagination, cfg.next ].filter( function ( selector ) {
			return ! validSelector( selector );
		} );
		if ( bad.length ) {
			if ( window.console && window.console.error ) {
				window.console.error( 'Collection Flow: not a valid CSS selector in WooCommerce › Collection Flow, the normal page links are kept:', bad.join( ' | ' ) );
			}
			return;
		}
		boot( true );
		watch();
	}

	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', start );
	} else {
		start();
	}
} )();
