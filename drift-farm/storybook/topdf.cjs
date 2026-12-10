const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const pg = await b.newPage();
  await pg.goto('file:///tmp/claude-0/s/795240434795/scratchpad/book/story.html'); await pg.waitForTimeout(1500);
  await pg.pdf({ path: '/tmp/claude-0/s/795240434795/scratchpad/book/표류농장_스토리북.pdf', width: '148mm', height: '210mm', printBackground: true, preferCSSPageSize: true });
  await b.close(); })();
