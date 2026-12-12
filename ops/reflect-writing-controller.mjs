// Synthetic UI adapter. Never grants access or exposes raw keys; no production auth or browser persistence.
export function createWritingController(vault){
  let phase='locked',revision=null,generation=0,busy=false;
  const snapshot=()=>Object.freeze({phase,revision,busy});
  function ready(...allowed){if(busy||!allowed.includes(phase))throw Error('Action unavailable');}
  function lock(){generation++;vault.lock();phase='locked';revision=null;return snapshot();}
  async function perform(action,next){const g=generation;busy=true;try{const result=await action();if(g!==generation)throw Error('Session locked');phase=next;return result;}finally{busy=false;}}
  return Object.freeze({
    snapshot,lock,
    async restore(secret){ready('locked');await perform(()=>vault.restore(secret),'idle');return snapshot();},
    begin(entry){ready('idle');const s=vault.journal.begin(entry);revision=s.revision;phase='writing';return snapshot();},
    edit(text){ready('writing','review','approved');const s=vault.journal.edit(text);revision=s.revision;phase='writing';return snapshot();},
    review(){ready('writing');const s=vault.journal.review(revision);phase='review';return s.text;},
    approve(confirmed){ready('review');vault.journal.approve(revision,confirmed);phase='approved';return snapshot();},
    discard(){ready('writing','review','approved');vault.journal.discard();phase='idle';revision=null;return snapshot();},
    async save(){ready('approved','retry');const g=generation;try{const result=await perform(()=>vault.journal.save(),'idle');revision=null;return result;}catch(e){if(g===generation)phase='retry';throw e;}},
    async read(entry){ready('idle');return perform(()=>vault.journal.read(entry),'idle');}
  });
}
