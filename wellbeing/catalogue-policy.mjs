export const MAX_SESSIONS=70;
export const categories=Object.freeze({breathe:'BREATHE',sleep:'SLEEP',reset:'RESET',meditate:'MEDITATE',soundscapes:'SOUNDSCAPES','daily-calm':'DAILY CALM'});
// Preserve all existing sleep/reset identifiers, including 11–15.
export const validSessionId=id=>typeof id==='string'&&/^(?:(?:breathe|meditate)-(?:0[1-9]|10)|(?:sleep|reset|soundscapes)-(?:0[1-9]|1[0-5])|daily-calm-0[1-5])$/.test(id);
export const categoryOf=id=>validSessionId(id)?id.slice(0,-3):null;
