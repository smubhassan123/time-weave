import { displaySettingValues, READER_COOKIE_NAME, READER_COOKIE_VERSION } from '@/shared/model';

/**
 * Source of the tiny inline script that applies the saved display settings before first
 * paint, so a reader who chose dark or Arabic names sees no flash. It is a constant with no
 * authored content. The allowed values come from the same schema as the cookie, and a value
 * that is not allowed is ignored, which leaves the default the server rendered.
 */
export function readerInitScript(): string {
  const allowed = JSON.stringify(displaySettingValues);
  return (
    '(function(){try{' +
    `var m=document.cookie.match(/(?:^|; )${READER_COOKIE_NAME}=([^;]*)/);` +
    'if(!m)return;' +
    'var c=JSON.parse(decodeURIComponent(m[1]));' +
    `if(!c||c.v!==${String(READER_COOKIE_VERSION)}||!c.settings)return;` +
    `var a=${allowed};` +
    'var r=document.documentElement;' +
    'for(var k in a){var v=c.settings[k];if(a[k].indexOf(v)!==-1)r.setAttribute("data-"+k,v)}' +
    '}catch(e){}})();'
  );
}
