var u="0.26.1";var x="seo-crawl-audit",v=`${x}/${u}`;import{mkdir as h,readFile as U,writeFile as $}from"node:fs/promises";import{dirname as E,isAbsolute as b,join as d,resolve as w}from"node:path";import{createInterface as R}from"node:readline/promises";async function m(e){let n=R({input:process.stdin,output:process.stdout});try{return(await n.question(e)).trim()}finally{n.close()}}var _="https://raw.githubusercontent.com/MelnixDev/seo-crawl-audit/v0/packages/core/config.schema.json",L="seo-audit.config.json",T=".github/workflows/seo-audit.yml",k=[".seo-audit.checkpoint.ndjson",".seo-audit.metrics.json",".seo-audit/history/","seo-audit-report.html","seo-audit-report.html.json"];function C(e){let n;try{n=new URL(e)}catch(t){throw new Error("init URL must be a full HTTP(S) URL",{cause:t})}if(!["http:","https:"].includes(n.protocol))throw new Error("init URL must be a full HTTP(S) URL");return n.hash="",n.href}function O(e){let n=(e??"none").trim().toLowerCase(),r={"":"none",none:"none",manual:"manual",scheduled:"scheduled",schedule:"scheduled","pull-request":"pull-request",pull_request:"pull-request",pr:"pull-request"}[n];if(!r)throw new Error("--workflow must be none, manual, scheduled, or pull-request");return r}function I(e){return`${JSON.stringify({$schema:_,url:e,sitemap:"auto",maxPages:100,concurrency:5,delay:100,timeout:1e4,respectRobots:!0,includeQuery:!1,trailingSlash:"preserve",maxRedirects:10,maxResponseBytes:5*1024*1024,enabledRules:null,severityOverrides:{},suppressions:[],regressionBudgets:{error:0},report:{}},null,2)}
`}function f(e="",n=""){return`      - uses: actions/checkout@v6${n}
      - name: Run SEO Crawl Audit
        id: seo
        uses: MelnixDev/seo-crawl-audit@v${u}
        with:
          config: seo-audit.config.json
          fail-on: error
          report: seo-audit-report.html${e}
      - name: Upload SEO report
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: seo-crawl-audit-report
          path: |
            \${{ steps.seo.outputs.report }}
            \${{ steps.seo.outputs.summary }}
          if-no-files-found: warn
`}function A(e){return e==="manual"?`name: SEO audit

on:
  workflow_dispatch:

permissions:
  contents: read

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
${f()}`:e==="scheduled"?`name: Scheduled SEO audit

on:
  workflow_dispatch:
  schedule:
    - cron: "0 6 * * 1"

permissions:
  contents: read

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
${f()}`:`name: SEO preview regression check

on:
  pull_request:

permissions:
  contents: read

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
${f(`
          url: \${{ vars.SEO_AUDIT_PREVIEW_URL }}
          baseline: .seo-audit.json`,`
      - name: Validate preview audit setup
        env:
          PREVIEW_URL: \${{ vars.SEO_AUDIT_PREVIEW_URL }}
        run: |
          if [ -z "$PREVIEW_URL" ]; then
            echo "Set the SEO_AUDIT_PREVIEW_URL repository variable." >&2
            exit 1
          fi
          if [ ! -f .seo-audit.json ]; then
            echo "Commit .seo-audit.json as the production baseline." >&2
            exit 1
          fi`)}`}function S(e){return e&&typeof e=="object"&&"code"in e&&typeof e.code=="string"?e.code:void 0}async function y(e){try{return await U(e,"utf8")}catch(n){if(S(n)==="ENOENT")return null;throw n}}async function M(e,n){if(n.force)return!0;if(!n.interactive||!n.ask)return!1;let t=await n.ask(`${e} already exists. Replace it? [y/N] `);return["y","yes"].includes(t.trim().toLowerCase())}async function g(e,n,t){let r=await y(e);if(r===n)return{path:e,status:"unchanged"};if(r!==null&&!await M(e,t))return{path:e,status:"skipped"};await h(E(e),{recursive:!0});try{await $(e,n,r===null?{encoding:"utf8",flag:"wx"}:{encoding:"utf8"})}catch(o){if(r===null&&S(o)==="EEXIST")return{path:e,status:"skipped"};throw o}return{path:e,status:r===null?"created":"updated"}}async function N(e,n){let t=await y(e),r=new Set((t??"").split(/\r?\n/u)),o=k.filter(a=>!r.has(a));if(o.length===0)return{path:e,status:"unchanged"};if(t!==null&&!n.force&&!n.yes){if(!n.interactive||!n.ask)return{path:e,status:"skipped"};let a=await n.ask(`Add SEO Crawl Audit recommendations to ${e}? [Y/n] `);if(["n","no"].includes(a.trim().toLowerCase()))return{path:e,status:"skipped"}}let c=t&&!t.endsWith(`
`)?`
`:"",s=t===null||!t.includes("# SEO Crawl Audit")?`# SEO Crawl Audit
`:"",i=`${c}${s}${o.join(`
`)}
`;return await h(E(e),{recursive:!0}),await $(e,`${t??""}${i}`,"utf8"),{path:e,status:t===null?"created":"updated"}}async function j(e={}){let n=w(e.directory??process.cwd()),t=e.interactive??!!(process.stdin.isTTY&&process.stdout.isTTY),r=e.ask??m,o=e.url?.trim()??"";if(!o&&t&&!e.yes&&(o=await r("Full site URL: ")),!o)throw new Error("init requires a full site URL");let c=C(o),s=e.workflow;s===void 0&&t&&!e.yes&&(s=await r("GitHub workflow [none/manual/scheduled/pull-request] (none): "));let i=O(s),a=e.configPath?b(e.configPath)?e.configPath:w(n,e.configPath):d(n,L),l={force:e.force??!1,yes:e.yes??!1,interactive:t,ask:r},p=[await g(a,I(c),l),await N(d(n,".gitignore"),l)];return i!=="none"&&p.push(await g(d(n,T),A(i),l)),{directory:n,url:c,workflow:i,files:p}}async function G(e,n){let t=await j({...n.directory!==void 0?{directory:n.directory}:{},...e!==void 0?{url:e}:{},...n.config!==void 0?{configPath:n.config}:{},...n.workflow!==void 0?{workflow:n.workflow}:{},...n.yes!==void 0?{yes:n.yes}:{},...n.force!==void 0?{force:n.force}:{}});if(n.json)return console.log(JSON.stringify({command:"init",...t},null,2)),0;console.log(`Initialized SEO Crawl Audit for ${t.url}`);for(let r of t.files)console.log(`  ${r.status.padEnd(9)} ${r.path}`);return t.workflow==="pull-request"&&console.log("Set the SEO_AUDIT_PREVIEW_URL repository variable and commit .seo-audit.json before enabling the PR check."),console.log("Review seo-audit.config.json, then run: seo-audit scan"),0}export{G as initCommand,j as initializeProject,A as workflowContent};
