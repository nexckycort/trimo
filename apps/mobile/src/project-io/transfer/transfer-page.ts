import type { Strings } from '@trimo/i18n'
import type { Palette } from '@trimo/theme'

type TransferPageStrings = Strings['transfer']

export const transferPage = (input: {
  strings: TransferPageStrings
  colors: Palette
}) => {
  const labels = scriptValue(input.strings)
  const styles = style(input.colors)
  const markup = pageMarkup(input.strings)
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(input.strings.title)}</title><style>${styles}</style></head><body>${markup}<script>${script(labels)}</script></body></html>`
}

const pageMarkup = (strings: TransferPageStrings) => `
<main>
  <h1>${escapeHtml(strings.title)}</h1>
  <p>${escapeHtml(strings.intro)}</p>
  <section class="card" id="connect-card">
    <form id="connect-form">
      <label for="code">${escapeHtml(strings.codeLabel)}</label>
      <input id="code" name="code" type="text" autocomplete="one-time-code" autocapitalize="characters" placeholder="${escapeHtml(strings.codePlaceholder)}" maxlength="32" required>
      <button id="connect-button" type="submit">${escapeHtml(strings.connect)}</button>
    </form>
    <p id="message" role="status" aria-live="polite"></p>
  </section>
  <div id="transfer" hidden>
    <section class="card">
      <h2>${escapeHtml(strings.offerTitle)}</h2>
      <p id="offer-name" class="offer-name"></p>
      <button id="download" type="button">${escapeHtml(strings.downloadArchive)}</button>
    </section>
    <section class="card">
      <h2>${escapeHtml(strings.uploadTitle)}</h2>
      <form id="upload-form">
        <label for="file">${escapeHtml(strings.chooseFile)}</label>
        <input id="file" type="file" accept=".trimo,application/vnd.trimo.project" required>
        <button id="upload-button" type="submit">${escapeHtml(strings.upload)}</button>
      </form>
      <progress id="progress" max="1" value="0" aria-label="${escapeHtml(strings.uploadProgress)}"></progress>
      <p id="upload-message" role="status" aria-live="polite"></p>
    </section>
  </div>
</main>`

const style = (colors: Palette) => `
:root {
  color-scheme: dark;
  --bg: ${escapeHtml(colors.background)};
  --fg: ${escapeHtml(colors.foreground)};
  --card: ${escapeHtml(colors.card)};
  --muted: ${escapeHtml(colors.mutedForeground)};
  --border: ${escapeHtml(colors.border)};
  --primary: ${escapeHtml(colors.primary)};
  --primary-fg: ${escapeHtml(colors.primaryForeground)};
  --danger: ${escapeHtml(colors.destructive)};
  font: 16px system-ui, sans-serif;
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--fg); min-height: 100vh; padding: 24px; }
main { max-width: 620px; margin: 8vh auto; }
h1, h2 { line-height: 1.2; }
h1 { font-size: 1.8rem; }
h2 { font-size: 1.2rem; }
p { color: var(--muted); line-height: 1.5; }
.card { background: var(--card); border: 1px solid var(--border); border-radius: 16px; padding: 20px; margin: 16px 0; }
label { display: block; margin: 14px 0 6px; }
input[type=text], input[type=file] { width: 100%; padding: 12px; background: var(--bg); border: 1px solid var(--border); border-radius: 8px; color: var(--fg); }
button { border: 0; border-radius: 8px; background: var(--primary); color: var(--primary-fg); font: inherit; font-weight: 650; padding: 12px 16px; margin-top: 14px; cursor: pointer; }
button:disabled { opacity: .55; cursor: wait; }
progress { width: 100%; height: 14px; accent-color: var(--primary); }
[hidden] { display: none !important; }
#message { min-height: 1.5em; color: var(--danger); }
.offer-name { overflow-wrap: anywhere; font-weight: 600; }`

const script = (labels: string) => `
(()=>{
  const t=${labels};
  const connect=document.getElementById('connect-form');
  const code=document.getElementById('code');
  const connectButton=document.getElementById('connect-button');
  const message=document.getElementById('message');
  const transfer=document.getElementById('transfer');
  const offerName=document.getElementById('offer-name');
  const download=document.getElementById('download');
  const uploadForm=document.getElementById('upload-form');
  const fileInput=document.getElementById('file');
  const uploadButton=document.getElementById('upload-button');
  const progress=document.getElementById('progress');
  const uploadMessage=document.getElementById('upload-message');
  let token='';
  let offerLabel='';
  const wait=()=>new Promise(resolve=>setTimeout(resolve,700));
  const rpc=async(name,data)=>{
    const response=await fetch('/v1/rpc/'+encodeURIComponent(name),{
      method:'POST',
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify(data)
    });
    const text=await response.text();
    return {status:response.status,data:text?JSON.parse(text):{}};
  };
  const fileUrl=key=>'/v1/files/'+key.split('/').map(encodeURIComponent).join('/')+'?t='+encodeURIComponent(token);
  const resultMessage=result=>result==='Ok'?t.imported:result==='Corrupt'?t.corrupt:result==='FromNewerVersion'?t.newer:result==='NoSpace'?t.noSpace:t.failed;
  const waitForStatus=async(id,state)=>{
    while(state.data._tag==='Importing'||state.data._tag==='Receiving'){
      await wait();
      state=await rpc('status',{id});
    }
    return state.data._tag==='Done'?state.data.result:'Failed';
  };
  const waitForImport=async id=>waitForStatus(id,await rpc('commit',{id}));
  connect.addEventListener('submit',async event=>{
    event.preventDefault();
    message.textContent=t.connecting;
    connectButton.disabled=true;
    const normalized=code.value.toUpperCase().replace(/[\\s-]/g,'').replace(/O/g,'0').replace(/[IL]/g,'1');
    if(!/^[0-9A-HJKMNP-TV-Z]{16}$/.test(normalized)){
      message.textContent=t.pairFailed;
      connectButton.disabled=false;
      return;
    }
    try{
      const paired=await fetch('/v1/pair',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({secret:normalized.slice(10)})
      });
      if(paired.status===429){message.textContent=t.locked;connectButton.disabled=false;return;}
      if(!paired.ok){message.textContent=paired.status===403?t.wrongCode:t.pairFailed;connectButton.disabled=false;return;}
      token=(await paired.json()).token;
      const info=await rpc('info',{});
      if(info.status!==200)throw new Error();
      message.textContent=t.connected;
      document.getElementById('connect-card').hidden=true;
      transfer.hidden=false;
      if(info.data.offer){
        offerLabel=info.data.offer.name+' · '+formatBytes(info.data.offer.files.reduce((sum,item)=>sum+item.bytes,0));
        offerName.textContent=offerLabel;
        download.hidden=false;
      }else{
        offerName.textContent=t.noOffer;
        download.hidden=true;
      }
    }catch{
      message.textContent=t.pairFailed;
      connectButton.disabled=false;
    }
  });
  download.addEventListener('click',async()=>{
    download.disabled=true;
    offerName.textContent=t.packing;
    try{
      let state=await rpc('archive',{});
      while(state.data._tag==='Packing'){await wait();state=await rpc('archive',{});}
      if(state.data._tag==='Ready'){offerName.textContent=offerLabel;location.href=fileUrl(state.data.key);return;}
      offerName.textContent=state.data._tag==='None'?t.noOffer:t.failed;
    }catch{offerName.textContent=t.failed;}
    finally{download.disabled=false;}
  });
  uploadForm.addEventListener('submit',async event=>{
    event.preventDefault();
    const file=fileInput.files[0];
    if(!file)return;
    uploadButton.disabled=true;
    uploadMessage.textContent=t.uploading;
    progress.value=0;
    try{
      const accepted=await rpc('upload',{name:file.name,bytes:file.size});
      if(accepted.data._tag==='NoSpace'){uploadMessage.textContent=t.noSpace;return;}
      if(accepted.data._tag==='Busy'){uploadMessage.textContent=t.busy;return;}
      if(accepted.status!==200||accepted.data._tag!=='Accepted')throw new Error();
      const prior=await rpc('status',{id:accepted.data.id});
      if(prior.data._tag==='Done'){uploadMessage.textContent=resultMessage(prior.data.result);return;}
      if(prior.data._tag==='Importing'){
        uploadMessage.textContent=resultMessage(await waitForStatus(accepted.data.id,prior));
        return;
      }
      let offset=prior.data._tag==='Receiving'?(prior.data.received.archive||0):0;
      progress.value=file.size?offset/file.size:0;
      while(offset<file.size){
        const chunk=file.slice(offset,Math.min(offset+16*1024*1024,file.size));
        const uploadUrl=fileUrl(accepted.data.key).replace('?t='+encodeURIComponent(token),'?offset='+offset+'&t='+encodeURIComponent(token));
        const response=await fetch(uploadUrl,{
          method:'PUT',
          headers:{Authorization:'Bearer '+token,'Content-Type':'application/octet-stream'},
          body:chunk
        });
        const payload=await response.json();
        if(response.status===409){offset=payload.received;continue;}
        if(response.status===413){uploadMessage.textContent=t.noSpace;return;}
        if(!response.ok)throw new Error();
        offset=payload.received;
        progress.value=file.size?offset/file.size:1;
      }
      uploadMessage.textContent=resultMessage(await waitForImport(accepted.data.id));
    }catch{uploadMessage.textContent=t.failed;}
    finally{uploadButton.disabled=false;}
  });
  const formatBytes=bytes=>{
    if(bytes<1000)return bytes+' '+t.bytes;
    const units=[t.kilobytes,t.megabytes,t.gigabytes];
    let value=bytes/1000;
    let unit=0;
    while(value>=1000&&unit<units.length-1){value/=1000;unit++;}
    return value.toFixed(value<10?1:0)+' '+units[unit];
  };
})();`

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        character
      ]!
  )

const scriptValue = (value: TransferPageStrings) =>
  JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
