import {
  displayOverridesSchema,
  displaySettingValues,
  READER_COOKIE_NAME,
  READER_COOKIE_VERSION,
} from '@/shared/model';

/**
 * Source of the tiny inline script that applies the display settings before first paint, so a
 * reader who chose dark or Arabic names sees no flash. The saved settings come first, then the
 * choices the link being opened carries (`?dates=…&ages=…`), which show for this view only and
 * are never saved. It is a constant with no authored content. The allowed values come from the
 * same schemas as the cookie and the link, and a value that is not allowed is ignored, which
 * leaves the default the server rendered.
 */
export function readerInitScript(): string {
  const allowed = JSON.stringify(displaySettingValues);
  const carried = JSON.stringify(Object.keys(displayOverridesSchema.shape));
  return (
    `(function(){var a=${allowed};var r=document.documentElement;` +
    'try{' +
    `var m=document.cookie.match(/(?:^|; )${READER_COOKIE_NAME}=([^;]*)/);` +
    'if(m){var c=JSON.parse(decodeURIComponent(m[1]));' +
    `if(c&&c.v===${String(READER_COOKIE_VERSION)}&&c.settings){` +
    'for(var k in a){var v=c.settings[k];if(a[k].indexOf(v)!==-1)r.setAttribute("data-"+k,v)}' +
    '}}}catch(e){}' +
    'try{' +
    'var q=new URLSearchParams(location.search);' +
    `${carried}.forEach(function(k){var v=q.get(k);if(v!==null&&a[k].indexOf(v)!==-1)r.setAttribute("data-"+k,v)});` +
    '}catch(e){}' +
    '})();'
  );
}
