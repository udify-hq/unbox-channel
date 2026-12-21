/**
 * The full-report tab has no panel around it, so it carries its own Download menu:
 * .md, .json, .pdf (print) and .html. The files are the same ones the panel menu saves.
 */
export interface ReportFiles {
  html: string;
  markdown: string;
  json: string;
  /** File name without extension. Omitted: unbox-breakdown. */
  name?: string;
}

const STYLE = `<style>
.unbox-dl{position:fixed;top:12px;right:12px;z-index:20;font:600 13px/1 system-ui,sans-serif}
.unbox-dl summary{list-style:none;display:inline-flex;align-items:center;gap:10px;height:32px;padding:0 12px;border:1px solid var(--line,#ddd6c8);border-radius:8px;background:#fff;color:var(--ink,#1c2433);cursor:pointer;user-select:none}
.unbox-dl summary::-webkit-details-marker{display:none}
.unbox-dl summary::after{content:"";width:7px;height:7px;margin-top:-2px;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg)}
.unbox-dl[open] summary::after{transform:rotate(-135deg);margin-top:2px}
.unbox-dl .unbox-dl-menu{position:absolute;top:calc(100% + 4px);right:0;display:flex;flex-direction:column;gap:4px;padding:4px;background:#fff;border:1px solid var(--line,#ddd6c8);border-radius:8px;box-shadow:0 8px 20px rgba(28,36,51,.12)}
.unbox-dl .unbox-dl-menu button{display:block;width:100%;min-width:64px;height:32px;padding:0 10px;border:1px solid var(--line,#ddd6c8);border-radius:8px;background:#fff;color:var(--ink,#1c2433);font:inherit;text-align:center;cursor:pointer}
@media print{.unbox-dl{display:none !important}}
</style>`;

/** The download menu. A channel compare has no breakdown JSON, so it offers no .json. */
const menu = (withJson: boolean): string =>
  `<details class="unbox-dl"><summary>Download</summary><div class="unbox-dl-menu">${["md", ...(withJson ? ["json"] : []), "pdf", "html"]
    .map((kind) => `<button type="button" data-unbox-file="${kind}">.${kind}</button>`)
    .join("")}</div></details>`;

const SCRIPT = `<script>
(function(){
var node=document.getElementById("unbox-files");
var files=node?JSON.parse(node.textContent||"{}"):{};
var base=files.name||"unbox-breakdown";
function save(name,body,type){
  var a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([body],{type:type}));
  a.download=name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function(){URL.revokeObjectURL(a.href);},1000);
}
function withLang(html){
  var vi=document.getElementById("lang-vi");
  var id=vi&&vi.checked?"lang-vi":"lang-en";
  var cleared=html.replace('id="lang-en" checked','id="lang-en"').replace('id="lang-vi" checked','id="lang-vi"');
  return cleared.replace('id="'+id+'"','id="'+id+'" checked');
}
document.addEventListener("click",function(event){
  var target=event.target;
  var button=target&&target.closest?target.closest("[data-unbox-file]"):null;
  if(!button)return;
  var menu=button.closest("details");
  if(menu)menu.open=false;
  var kind=button.getAttribute("data-unbox-file");
  if(kind==="md")save(base+".md",files.markdown||"","text/markdown");
  if(kind==="json")save(base+".json",files.json||"","application/json");
  if(kind==="html")save(base+".html",withLang(files.html||""),"text/html");
  if(kind==="pdf"){
    var all=document.querySelectorAll("details:not(.unbox-dl)");
    for(var i=0;i<all.length;i++)all[i].open=true;
    window.print();
  }
});
})();
</script>`;

/** JSON that cannot close the script element it sits in. */
function inlineJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

/** The report HTML for the full-report tab, with the Download menu and the files it saves. */
export function withDownloadMenu(files: ReportFiles): string {
  const data = `<script type="application/json" id="unbox-files">${inlineJson(files)}</script>`;
  const extra = `${STYLE}${menu(files.json !== "")}${data}${SCRIPT}`;
  const at = files.html.indexOf("<body>");
  if (at === -1) return `${extra}${files.html}`;
  const end = at + "<body>".length;
  return `${files.html.slice(0, end)}\n${extra}${files.html.slice(end)}`;
}
