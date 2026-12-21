// Embedded in the offline report. Keep untrusted values out of HTML strings.
export const duplicateStyle = `
#duplicate-tools{display:flex;gap:12px;flex-wrap:wrap;align-items:center;padding:12px 20px;}
#duplicate-tools select{width:auto;max-width:100%}
#duplicate-groups details{border-top:1px solid var(--l);padding:12px 20px;overflow-wrap:anywhere}
#duplicate-groups summary{cursor:pointer;font-weight:600;display:flex;gap:12px;align-items:center}
#duplicate-groups summary::before{content:"+";font-size:20px}
#duplicate-groups details[open] summary::before{content:"−"}
#duplicate-groups summary::-webkit-details-marker{display:none}
#duplicate-groups b{margin-left:auto;background:var(--w);border-radius:var(--r);white-space:nowrap;padding:4px 10px}
#duplicate-groups ul{list-style:none;padding:0;margin:8px 0}
#duplicate-groups li{background:var(--w);margin-top:3px;padding:8px 12px}
`;

export const duplicateControls = `
<div id="duplicate-tools" hidden>
  <div class="modes"><button type="button" id="duplicate-table"></button><button type="button" id="duplicate-mode"></button></div>
  <select id="duplicate-size"><option value="0"></option><option value="2"></option><option value="3"></option></select>
  <button type="button" id="duplicate-expand"></button>
</div>`;

export const duplicateScript = `
  const groupBox=byId("duplicate-groups"), groupMode=byId("duplicate-mode"), groupSize=byId("duplicate-size"), expand=byId("duplicate-expand");
  let preferGroups=true;
  function groupDuplicates(rows, size){
    const groups=new Map();
    for(const item of rows){
      const evidence=item.evidence||{};
      const urls=Array.isArray(evidence.urls)?evidence.urls.filter(u=>typeof u==="string"&&u):[];
      const title=typeof evidence.actual==="string"?evidence.actual.trim():"";
      const key=JSON.stringify([item.lifecycle==="resolved",title.toLowerCase()||urls.sort(),!title&&!urls.length?item.url:null]);
      let group=groups.get(key);
      if(!group){
        group={title,urls:new Set(urls),rows:[],matched:new Set()};
        groups.set(key,group);
      }
      group.urls.add(item.url);
      group.matched.add(item.url);
      group.rows.push(item);
    }
    return [...groups.values()].filter(g=>size===0||(size===2?g.urls.size===2:g.urls.size>=3))
      .sort((a,b)=>b.urls.size-a.urls.size);
  }
  function updateExpand(){
    const closed=groupBox.querySelector("details:not([open])");
    expand.textContent=closed?(locale==="uk"?"Розгорнути всі":"Expand all"):(locale==="uk"?"Згорнути всі":"Collapse all");
    expand.disabled=!groupBox.childElementCount;
  }
  function prepareGroups(){
    const uk=locale==="uk";
    const supported=["duplicate-title","duplicate-description","duplicate-content"].includes(rule.value);
    byId("duplicate-tools").hidden=!supported;
    groupBox.replaceChildren();
    groupBox.hidden=!supported||!preferGroups;
    groupSize.hidden=expand.hidden=groupBox.hidden;
    groupMode.textContent=uk?"Групи":"Groups";
    groupMode.setAttribute("aria-pressed",String(preferGroups));
    byId("duplicate-table").textContent=uk?"Таблиця":"Table";
    byId("duplicate-table").setAttribute("aria-pressed",String(!preferGroups));
    mark(groupMode,"groups");mark(byId("duplicate-table"),"table");
    groupSize.setAttribute("aria-label",uk?"Розмір групи":"Group size");
    const names=uk?["Усі групи","Рівно 2 URL","3 і більше URL"]:["All groups","Exactly 2 URLs","3 or more URLs"];
    names.forEach((name,i)=>groupSize.options[i].textContent=name);
    if(groupBox.hidden)return null;
    const groups=groupDuplicates(lastFiltered,Number(groupSize.value));
    lastFiltered=groups.flatMap(g=>g.rows);
    return groups;
  }
  function drawGroups(groups,offset){
    const uk=locale==="uk";
    groups.forEach((group,index)=>{
      const box=document.createElement("details"), summary=document.createElement("summary"), count=document.createElement("b");
      const heading=group.title||(uk?"Однаковий контент":"Identical content")+" · "+(offset+index+1);
      summary.textContent=heading;
      count.textContent=number(group.urls.size)+(uk?" URL":" URLs");
      summary.append(count);
      box.append(summary);
      const list=document.createElement("ul");
      for(const url of group.urls){
        const li=document.createElement("li"), href=safeHttpUrl(url);
        if(href){
          const link=document.createElement("a");
          link.href=href;link.target="_blank";link.rel="noopener noreferrer";link.textContent=url;li.append(link);
        }else li.textContent=url;
        if(!group.matched.has(url))li.append(uk?" · для порівняння":" · for comparison");
        list.append(li);
      }
      box.append(list);
      box.open=groups.length===1;
      groupBox.append(box);
    });
    updateExpand();
  }
  groupBox.addEventListener("toggle",updateExpand,true);
  expand.addEventListener("click",()=>{
    const open=Boolean(groupBox.querySelector("details:not([open])"));
    for(const box of groupBox.children)box.open=open;
    updateExpand();
  });
  byId("duplicate-table").addEventListener("click",()=>{preferGroups=false;currentPage=1;render();reveal(tbody)});
  groupMode.addEventListener("click",()=>{preferGroups=true;currentPage=1;render();reveal(groupBox)});
  groupSize.addEventListener("change",()=>{currentPage=1;render()});
`;
