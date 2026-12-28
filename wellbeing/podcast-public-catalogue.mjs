import {validatePodcastRelease} from './podcast-release-validation.mjs';
// Only explicitly reviewed records may be added here through the release process.
export const podcastReleases=Object.freeze([]);
export function publicPodcastCatalogue(records=podcastReleases){
 if(!Array.isArray(records))return [];
 const counts=new Map();
 for(const r of records)if(r&&typeof r.id==='string')counts.set(r.id,(counts.get(r.id)||0)+1);
 return records.filter(r=>r&&r.access==='guest'&&counts.get(r.id)===1&&validatePodcastRelease(r).length===0).map(r=>({id:r.id,title:r.title,voice:r.voice,durationSeconds:r.durationSeconds,syntheticVoice:r.syntheticVoice}));
}
