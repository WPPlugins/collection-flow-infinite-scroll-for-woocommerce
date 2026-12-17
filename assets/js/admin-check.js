/* Collection Flow – "Check my theme" on the settings page. */
( function () {
	'use strict';

	var cfg = window.cfisfwCheck;
	var button = document.getElementById( 'cfisfw-check' );
	var out = document.getElementById( 'cfisfw-check-result' );
	if ( ! cfg || ! button || ! out || ! window.fetch || ! window.DOMParser ) {
		return;
	}

	function line( ok, text ) {
		var p = document.createElement( 'p' );
		var mark = document.createElement( 'span' );
		mark.className = 'dashicons ' + ( ok ? 'dashicons-yes-alt' : 'dashicons-warning' );
		mark.style.color = ok ? '#00a32a' : '#d63638';
		mark.setAttribute( 'aria-hidden', 'true' );
		p.appendChild( mark );
		p.appendChild( document.createTextNode( ' ' + text ) );
		out.appendChild( p );
	}

	function query( root, selector, all ) {
		try {
			return all ? root.querySelectorAll( selector ) : root.querySelector( selector );
		} catch ( err ) {
			return all ? [] : null;
		}
	}

	function report( html ) {
		var doc = new DOMParser().parseFromString( html, 'text/html' );
		out.textContent = '';
		if ( ! cfg.enabled ) {
			line( false, cfg.i18n.disabled );
			return;
		}
		var marks = doc.querySelectorAll( '[data-cfisfw-main]' );
		var list = null;
		if ( marks.length ) {
			var mark = marks[ 0 ];
			try {
				list = mark.matches( cfg.container ) ? mark : ( mark.parentElement && mark.parentElement.closest( cfg.container ) ) || mark;
			} catch ( err ) {
				list = mark;
			}
		}
		if ( ! list ) {
			line( false, cfg.i18n.noList );
			if ( doc.querySelector( '.elementor, [data-elementor-type], .et_pb_section, .et-l, .brxe-container, .fl-builder-content, .vc_row' ) ) {
				line( false, cfg.i18n.builder );
			}
			return;
		}
		line( true, cfg.i18n.list.replace( '%d', String( query( list, cfg.item, true ).length ) ) );
		if ( html.indexOf( 'cfisfwConfig' ) === -1 ) {
			line( false, cfg.i18n.noScript );
		}
		var pagination = query( doc, cfg.pagination, false );
		if ( ! pagination ) {
			line( false, cfg.i18n.noPages );
			return;
		}
		line( true, cfg.i18n.pagination );
		line( !! query( doc, cfg.next, false ), query( doc, cfg.next, false ) ? cfg.i18n.next : cfg.i18n.noNext );
	}

	button.addEventListener( 'click', function () {
		out.textContent = cfg.i18n.running;
		button.disabled = true;
		fetch( cfg.shop, { credentials: 'same-origin' } )
			.then( function ( response ) {
				if ( ! response.ok ) {
					throw new Error( 'HTTP ' + response.status );
				}
				return response.text();
			} )
			.then( report )
			.catch( function () {
				out.textContent = '';
				line( false, cfg.i18n.failed );
			} )
			.then( function () {
				button.disabled = false;
			} );
	} );
} )();
