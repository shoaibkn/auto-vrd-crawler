import { PlaywrightCrawler, Dataset } from 'crawlee';

const crawler = new PlaywrightCrawler({
    headless: false,
    maxRequestsPerCrawl: 1,
    maxRequestRetries: 0,
    requestHandlerTimeoutSecs: 10 * 60 *1000,

    async requestHandler({ page, log }) {
        // ───── LOGIN ─────
        await page.goto('https://autovrd.com/', { waitUntil: 'networkidle' });

        await page.fill("input[name='u_name']", process.env.username ?? '');
        await page.fill("input[name='u_pass']", process.env.password ?? '');

        await Promise.all([
            page.waitForNavigation({ waitUntil: 'networkidle' }),
            page.press("input[name='u_pass']", 'Enter'),
        ]);

        // ───── SELECT SEASON ─────
        await page.click('.select2-selection--single');
        await page.waitForSelector('.select2-search__field');
        await page.fill('.select2-search__field', 'F');
        await page.keyboard.press('Enter');

        const submitBtn =
            'body > div > div > div > div > div > div.card-body > form > div:nth-child(3) > div > div > button';

        await Promise.all([
            page.waitForNavigation({ waitUntil: 'networkidle' }),
            page.click(submitBtn),
        ]);

        const NO_DATA_TEXT = 'No Sample Order Found!!';

        for (let season = 24; season <= 24; season++) {
            for (let pageNo = 1; pageNo <= 30; pageNo++) {
                const url = `https://autovrd.com/sample-order.html?user=&season=${season}&page=${pageNo}`;
                await page.goto(url, { waitUntil: 'networkidle' });
                await page.waitForTimeout(1000);

                const noData = await page.$eval(
                    'body > div > div.content-wrapper table tbody div',
                    el => el.textContent?.trim()
                ).catch(() => '');

                if (noData === NO_DATA_TEXT) break;

                const rows = await page.$$(
                    'body > div > div.content-wrapper table tbody tr'
                );

                for (let i = 0; i < rows.length; i++) {
                    const current = await page.$$(
                        'body > div > div.content-wrapper table tbody tr'
                    );
                    const link = await current[i]?.$('td:nth-child(2) a');
                    if (!link) continue;

                    await Promise.all([
                        page.waitForNavigation({ waitUntil: 'networkidle' }),
                        link.click(),
                    ]);

                    await page.waitForTimeout(1000);

                    // ───── FULL s-ORDER + ARTICLES EXTRACTION ─────
                    const sOrder = await page.evaluate(`
(() => {
  function t(e){return e&&e.textContent?e.textContent.replace(/\\s+/g,' ').trim():'';}
  function img(e){return e&&e.src?e.src:'';}

  const out = {};

  // ───── TITLE ─────
  out.title = t(document.querySelector('#printableArea > h5'));

  // ───── TABLE 1 (ORDER INFO) ─────
  const t1 = document.querySelector('#printableArea > table:nth-child(2)');
  out.order = {};

  if(t1){
    const rows = t1.querySelectorAll('tr');
    rows.forEach(r=>{
      const th = r.querySelector('th');
      const td = r.querySelectorAll('td');
      if(!th) return;

      const key = t(th);

      if(key === "Customer's Info"){
        const c0 = td[0]?.innerHTML.replace(/<br\\s*\\/?>/gi,'\\n').split('\\n').map(s=>s.trim()).filter(Boolean) || [];
        const c1 = td[1]?.innerHTML.replace(/<br\\s*\\/?>/gi,'\\n').split('\\n').map(s=>s.trim()).filter(Boolean) || [];

        out.customer = {
          name: c0[0] || '',
          email: c0[1] || '',
          phone: c0[2] || '',
          city: c1[0] || '',
          country: c1[1] || '',
          bankDetails: t(td[2]),
          deliveryAddress: t(td[3]),
          shippingAccount: t(td[4])
        };
      } else {
        out.order[key] = t(td[0]);
      }
    });
  }

  // ───── TABLE 2 (LOGISTICS) ─────
  const t2 = document.querySelector('#printableArea > table:nth-child(7)');
  out.logistics = {};

  if(t2){
    const trs = t2.querySelectorAll('tr');
    trs.forEach(tr=>{
      const ths = tr.querySelectorAll('th');
      const tds = tr.querySelectorAll('td');
      for(let i=0;i<ths.length;i++){
        out.logistics[t(ths[i])] = t(tds[i]);
      }
    });
  }

  // ───── ARTICLES ─────
  out.articles = [];
  const artTable = document.querySelector('#printableArea > table:nth-child(5)');
  if(artTable){
    const rows = artTable.querySelectorAll('tbody tr');
    rows.forEach(r=>{
      const td = r.querySelectorAll('td');
      if(td.length < 10) return;

      const a = td[2].querySelector('a');
      const modalId = a?.getAttribute('data-target');

      const article = {
        sno: t(td[0]),
        image: img(td[1].querySelector('img')),
        code: t(td[2]),
        last: t(td[3]),
        sole: t(td[4]),
        lining: t(td[5]),
        sock: t(td[6]),
        up1: t(td[7]),
        up2: t(td[8]),
        up3: t(td[9]),
        heel: t(td[10]),
        colour: t(td[11]),
        accessories: t(td[12]),
        price: t(td[13]),
        sellingPrice: t(td[14]),
        margin: t(td[15]),
        qty: t(td[16]),
        totalPrice: t(td[17]),
        details: {}
      };

      if(modalId){
        const m = document.querySelector(modalId);
        if(m){
          const trs = m.querySelectorAll('tbody tr');
          trs.forEach(tr=>{
            const th = tr.querySelector('th');
            const td = tr.querySelector('td');
            if(th && td){
              article.details[t(th)] = t(td);
            }
          });

          article.details.extraImages =
            Array.from(m.querySelectorAll('.imgArticleDetails img'))
              .map(i=>i.src).filter(Boolean);
        }
      }

      out.articles.push(article);
    });
  }

  return out;
})()
                    `);

                    await Dataset.pushData({
                        season,
                        page: pageNo,
                        ...sOrder
                    });

                    await Promise.all([
                        page.waitForNavigation({ waitUntil: 'networkidle' }),
                        page.goBack(),
                    ]);
                    await page.waitForTimeout(500);
                }
            }
        }

        log.info('Crawl finished');
    },
});

await crawler.run(['https://autovrd.com/']);
