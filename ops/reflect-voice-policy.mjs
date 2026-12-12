// Synthetic voice workflow contract, not microphone, speech recognition or TTS integration.
export function createVoiceReview({transcriber,player}){
  let phase='idle',text='',revision=0,reviewed=null,approved=null,epoch=0;
  let active=null;
  const local=a=>a?.verifiedLocal===true&&typeof a.run==='function';
  const snapshot=()=>Object.freeze({phase,text,revision,reviewed,approved});
  const invalidate=()=>{reviewed=null;approved=null;};
  const cancel=()=>{epoch++;active?.abort();active=null;text='';invalidate();phase='idle';return snapshot();};
  function edit(value){
    if(!['draft','reviewed','approved'].includes(phase)||typeof value!=='string'||value.length>20000||!Number.isSafeInteger(revision+1))throw Error('Edit unavailable');
    text=value;revision++;invalidate();phase='draft';return snapshot();
  }
  return Object.freeze({snapshot,cancel,edit,
    async transcribe(audio,{consent=false}={}){
      if(phase!=='idle'||consent!==true||!local(transcriber)||!(audio instanceof Uint8Array)||!audio.length||audio.length>8*1024*1024)throw Error('Local transcription unavailable');
      const owned=audio.slice(),g=++epoch,controller=new AbortController();active=controller;phase='transcribing';
      try{const result=await transcriber.run(owned,{signal:controller.signal});if(g!==epoch)throw Error('Cancelled');if(typeof result!=='string'||!result.trim()||result.length>20000)throw Error('Transcript unavailable');phase='draft';return edit(result);}
      catch(e){if(g===epoch)cancel();throw Error('Transcription not completed');}
      finally{owned.fill(0);if(g===epoch)active=null;}
    },
    read(){if(phase!=='draft'||!text.trim())throw Error('Review unavailable');reviewed=revision;phase='reviewed';return snapshot();},
    async listen(){if(phase!=='draft'||!text.trim()||!local(player))throw Error('Local playback unavailable');const g=++epoch,r=revision,value=text,controller=new AbortController();active=controller;phase='playing';
      try{const result=await player.run(value,{signal:controller.signal});if(g!==epoch||r!==revision||result?.completed!==true)throw Error('Playback not completed');reviewed=r;phase='reviewed';return snapshot();}
      catch(e){if(g===epoch){invalidate();phase='draft';}throw Error('Playback not completed');}
      finally{if(g===epoch)active=null;}
    },
    approve(confirmed){if(phase!=='reviewed'||reviewed!==revision||confirmed!==true)throw Error('Approval unavailable');approved=revision;phase='approved';return snapshot();},
    handoff(){if(phase!=='approved'||approved!==revision)throw Error('Approval required');const result=Object.freeze({text,revision});cancel();return result;}
  });
}
