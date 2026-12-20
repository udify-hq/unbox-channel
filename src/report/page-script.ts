/**
 * Inline controls for the self-contained HTML report.
 * The extension CSP hashes this exact string so the sandboxed report can run it.
 */
export const PAGE_SCRIPT = `(function(){
function lang(){var vi=document.getElementById("lang-vi");return vi&&vi.checked?"vi":"en";}
function card(){return document.querySelector((lang()==="vi"?".vi":".en")+" details.dna");}
function summaryText(){var node=card();var pre=node&&node.querySelector(".dna-summary");return pre?pre.textContent||"":"";}
function fallbackCopy(text){
  var area=document.createElement("textarea");
  area.value=text;
  area.setAttribute("readonly","");
  area.style.position="fixed";
  area.style.top="0";
  area.style.left="-9999px";
  document.body.appendChild(area);
  area.focus();
  area.select();
  area.setSelectionRange(0,area.value.length);
  var ok=false;
  try{ok=document.execCommand("copy");}catch(err){ok=false;}
  area.remove();
  return ok;
}
function copyViaParent(text){
  return new Promise(function(resolve,reject){
    var id=String(Date.now())+"-"+String(Math.random());
    var timer=0;
    function done(ok){
      window.removeEventListener("message",onMsg);
      clearTimeout(timer);
      if(ok)resolve();
      else reject(new Error("copy failed"));
    }
    function onMsg(event){
      var data=event.data;
      if(!data||data.type!=="unbox-report-copy-result"||data.id!==id)return;
      done(!!data.ok);
    }
    window.addEventListener("message",onMsg);
    timer=setTimeout(function(){done(false);},1500);
    window.parent.postMessage({type:"unbox-report-copy",id:id,text:text},"*");
  });
}
function copyHere(text){
  function fallback(){
    if(!fallbackCopy(text))throw new Error("copy failed");
  }
  if(navigator.clipboard&&navigator.clipboard.writeText)return navigator.clipboard.writeText(text).catch(function(){fallback();});
  try{fallback();return Promise.resolve();}catch(err){return Promise.reject(err);}
}
function copyText(text){
  if(window.parent&&window.parent!==window)return copyViaParent(text).catch(function(){return copyHere(text);});
  return copyHere(text);
}
function markCopy(button,ok){
  if(!button)return;
  var was=button.getAttribute("data-label")||button.textContent||"";
  button.setAttribute("data-label",was);
  var vi=lang()==="vi";
  button.textContent=ok?(vi?"Đã sao chép":"Copied"):(vi?"Không sao chép được":"Could not copy");
  setTimeout(function(){button.textContent=button.getAttribute("data-label")||was;},2000);
}
function finishCopy(button,text){
  copyText(text).then(function(){markCopy(button,true);},function(){markCopy(button,false);});
}
function printPdf(){
  var nodes=document.querySelectorAll("details");
  for(var i=0;i<nodes.length;i++)nodes[i].open=true;
  window.print();
}
function wrap(ctx,line){
  var words=line.split(" "),rows=[],row="";
  words.forEach(function(word){
    var next=row?row+" "+word:word;
    if(row&&ctx.measureText(next).width>1070){rows.push(row);row=word;}
    else row=next;
  });
  if(row)rows.push(row);
  return rows;
}
function download(){
  var node=card();if(!node)return;
  var lines=[].map.call(node.querySelectorAll("li"),function(li){return li.textContent||"";});
  var canvas=document.createElement("canvas");
  var ctx=canvas.getContext("2d");if(!ctx)return;
  ctx.font="28px system-ui, sans-serif";
  var rows=[];
  lines.forEach(function(line){rows=rows.concat(wrap(ctx,line));});
  var height=Math.max(630,160+rows.length*40+48);
  canvas.width=1200;canvas.height=height;
  ctx.fillStyle="#f6f4ef";ctx.fillRect(0,0,1200,height);
  ctx.fillStyle="#1c2433";ctx.font="700 42px system-ui, sans-serif";
  ctx.fillText(lang()==="vi"?"DNA kênh":"Channel DNA",64,90);
  ctx.font="28px system-ui, sans-serif";
  var y=160;
  rows.forEach(function(row){ctx.fillText(row,64,y);y+=40;});
  canvas.toBlob(function(blob){
    if(!blob)return;
    var a=document.createElement("a");
    a.href=URL.createObjectURL(blob);
    a.download="channel-dna.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function(){URL.revokeObjectURL(a.href);},1000);
  });
}
document.addEventListener("click",function(event){
  var target=event.target;
  if(!target||!target.closest)return;
  var copy=target.closest("[data-dna-copy]");
  if(copy)finishCopy(copy,summaryText());
  var blueprintCopy=target.closest("[data-blueprint-copy]");
  if(blueprintCopy){
    var id=blueprintCopy.getAttribute("data-copy-target");
    var node=id?document.getElementById(id):null;
    finishCopy(blueprintCopy,node&&node.textContent?node.textContent:"");
  }
  var blueprintTab=target.closest("[data-blueprint-tab]");
  if(blueprintTab){
    var root=blueprintTab.closest(".blueprint-tabs");
    if(root){
      var name=blueprintTab.getAttribute("data-blueprint-tab");
      root.querySelectorAll("[data-blueprint-tab]").forEach(function(other){other.setAttribute("aria-selected",other===blueprintTab?"true":"false");});
      root.querySelectorAll("[data-blueprint-panel]").forEach(function(panel){
        if(panel.getAttribute("data-blueprint-panel")===name)panel.removeAttribute("hidden");
        else panel.setAttribute("hidden","");
      });
    }
  }
  if(target.closest("[data-dna-download]"))download();
  if(target.closest("[data-print-pdf]"))printPdf();
});
})();`;
