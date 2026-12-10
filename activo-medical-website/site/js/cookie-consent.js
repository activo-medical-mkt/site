/* Cookie notice (CookieConsent v3 by orestbida, loaded from jsDelivr in the shared head).
   Same setup as drasofiarincon.com: analytics and ad measurement are on by default (off for ads
   when the browser sends Global Privacy Control). The visitor can change them in "Configurar" or
   later with the round cookie button. Each choice is passed to Google (Consent Mode), the Meta
   Pixel and Microsoft Clarity. */
(function () {
  'use strict';

  function applyConsent(categories) {
    var analytics = categories.indexOf('analytics') !== -1;
    var ads = categories.indexOf('ads') !== -1;

    if (typeof window.gtag === 'function') {
      window.gtag('consent', 'update', {
        analytics_storage: analytics ? 'granted' : 'denied',
        ad_storage: ads ? 'granted' : 'denied',
        ad_user_data: ads ? 'granted' : 'denied',
        ad_personalization: 'denied'
      });
    }
    if (typeof window.fbq === 'function') window.fbq('consent', ads ? 'grant' : 'revoke');
    if (typeof window.clarity === 'function') window.clarity('consent', analytics);

    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event: 'cookie_consent_update', consent_analytics: analytics, consent_ads: ads });
  }

  function showButton() {
    var button = document.getElementById('cc-floating-btn');
    if (button) button.classList.add('is-visible');
  }

  // English pages (/en/) set <html lang="en">.
  var EN = document.documentElement.lang.indexOf('en') === 0;

  function init() {
    if (typeof CookieConsent === 'undefined') return;

    // For testing: ?reset or #reset clears the choice so the notice shows again.
    if (new URLSearchParams(location.search).has('reset') || location.hash === '#reset') {
      document.cookie = 'cc_cookie=; Max-Age=0; path=/';
    }

    CookieConsent.run({
      cookie: { name: 'cc_cookie', expiresAfterDays: 365, sameSite: 'Lax' },
      disablePageInteraction: false,
      guiOptions: {
        consentModal: { layout: 'box', position: 'bottom center', flipButtons: false },
        preferencesModal: { layout: 'box' }
      },
      categories: {
        necessary: { enabled: true, readOnly: true },
        analytics: {
          enabled: true,
          autoClear: { cookies: [{ name: /^_ga/ }, { name: /^_gid$/ }, { name: /^_gat/ }, { name: /^_clck$/ }, { name: /^_clsk$/ }] }
        },
        ads: {
          enabled: !navigator.globalPrivacyControl,
          autoClear: { cookies: [{ name: /^_gcl_/ }, { name: /^_gac_/ }, { name: /^_fbp$/ }, { name: /^_fbc$/ }] }
        }
      },
      language: {
        default: EN ? 'en' : 'es',
        translations: {
          es: {
            consentModal: {
              title: 'Tu privacidad',
              description: 'Usamos cookies para que el sitio funcione, medir visitas y medir los resultados de nuestros anuncios. Puedes desactivarlas en Configurar. Consulta nuestra <a href="/politica-de-privacidad/">política de privacidad</a>.',
              acceptAllBtn: 'Aceptar',
              showPreferencesBtn: 'Configurar'
            },
            preferencesModal: {
              title: 'Preferencias de cookies',
              acceptAllBtn: 'Aceptar todo',
              acceptNecessaryBtn: 'Solo necesarias',
              savePreferencesBtn: 'Guardar preferencias',
              closeIconLabel: 'Cerrar',
              sections: [
                {
                  title: 'Cookies necesarias',
                  description: 'Permiten la navegación, recuerdan tu elección de privacidad y ayudan a que el sitio funcione bien. No se pueden desactivar.',
                  linkedCategory: 'necessary'
                },
                {
                  title: 'Cookies analíticas',
                  description: 'Nos permiten entender de forma agregada cómo se usa el sitio (Google Analytics y Microsoft Clarity) para medir su desempeño y mejorarlo.',
                  linkedCategory: 'analytics'
                },
                {
                  title: 'Cookies publicitarias',
                  description: 'Nos permiten medir el resultado de nuestras campañas en Google y Meta, por ejemplo si un anuncio generó un contacto, y mostrar nuestros anuncios en Facebook e Instagram a personas que ya visitaron el sitio.',
                  linkedCategory: 'ads'
                }
              ]
            }
          },
          en: {
            consentModal: {
              title: 'Your privacy',
              description: 'We use cookies to make the site work, measure visits and measure the results of our ads. You can turn them off in Settings. See our <a href="/politica-de-privacidad/" hreflang="es">privacy policy</a> (in Spanish).',
              acceptAllBtn: 'Accept',
              showPreferencesBtn: 'Settings'
            },
            preferencesModal: {
              title: 'Cookie preferences',
              acceptAllBtn: 'Accept all',
              acceptNecessaryBtn: 'Necessary only',
              savePreferencesBtn: 'Save preferences',
              closeIconLabel: 'Close',
              sections: [
                {
                  title: 'Necessary cookies',
                  description: 'They let you browse the site, remember your privacy choice and help the site work properly. They cannot be turned off.',
                  linkedCategory: 'necessary'
                },
                {
                  title: 'Analytics cookies',
                  description: 'They help us understand, in aggregate, how the site is used (Google Analytics and Microsoft Clarity) so we can measure and improve it.',
                  linkedCategory: 'analytics'
                },
                {
                  title: 'Advertising cookies',
                  description: 'They let us measure the results of our Google and Meta campaigns, such as whether an ad led to an inquiry, and show our ads on Facebook and Instagram to people who already visited the site.',
                  linkedCategory: 'ads'
                }
              ]
            }
          }
        }
      },
      onConsent: function (param) { applyConsent(param.cookie.categories || []); showButton(); },
      onChange: function (param) { applyConsent(param.cookie.categories || []); showButton(); },
      // The X saves analytics and ad measurement (analytics only when the browser sends GPC).
      onModalReady: function (param) {
        if (param.modalName !== 'consentModal' || param.modal.querySelector('.cc-close-x')) return;
        var close = document.createElement('button');
        close.type = 'button';
        close.className = 'cc-close-x';
        close.setAttribute('aria-label', EN ? 'Close' : 'Cerrar');
        close.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
        close.addEventListener('click', function () {
          CookieConsent.acceptCategory(navigator.globalPrivacyControl ? ['analytics'] : ['analytics', 'ads']);
          CookieConsent.hide();
        });
        param.modal.appendChild(close);

        // Keep the X centered on the "Tu privacidad" line at every size: each layout pads the title
        // differently, so measure it instead of hard-coding a top per breakpoint.
        var title = param.modal.querySelector('.cm__title');
        if (title) {
          var align = function () {
            var t = title.getBoundingClientRect();
            var m = param.modal.getBoundingClientRect();
            if (!t.height) return;
            close.style.top = Math.round(t.top - m.top - param.modal.clientTop + t.height / 2 - close.offsetHeight / 2) + 'px';
          };
          align();
          if (window.ResizeObserver) new ResizeObserver(align).observe(param.modal);
          window.addEventListener('resize', align);
          if (document.fonts && document.fonts.ready) document.fonts.ready.then(align);
        }
      }
    });

    if (!document.getElementById('cc-floating-btn')) {
      var button = document.createElement('button');
      button.id = 'cc-floating-btn';
      button.type = 'button';
      button.setAttribute('aria-label', EN ? 'Cookie preferences' : 'Preferencias de cookies');
      button.title = EN ? 'Cookie preferences' : 'Preferencias de cookies';
      button.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>';
      button.addEventListener('click', function () { CookieConsent.showPreferences(); });
      document.body.appendChild(button);
      if (CookieConsent.validConsent()) showButton();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
