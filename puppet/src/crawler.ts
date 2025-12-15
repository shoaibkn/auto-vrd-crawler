import { PlaywrightCrawler } from 'crawlee';

const crawler = new PlaywrightCrawler({
    headless: false, // set true in production
    maxRequestsPerCrawl: 1,

    async requestHandler({ page, log }) {
        log.info('Opening login page');
        await page.goto('https://autovrd.com/', { waitUntil: 'networkidle' });

        // Enter username & password
        await page.fill("input[name='u_name']", process.env.username ?? '');
        await page.fill("input[name='u_pass']", process.env.password ?? '');

        // Submit form (press Enter OR click submit)
        await Promise.all([
            page.waitForNavigation({ waitUntil: 'networkidle' }),
            page.press("input[name='u_pass']", 'Enter'),
            // OR:
            // page.click("button[type='submit']")
        ]);

        log.info('Login successful, waiting for dashboard');

        // Click the select dropdown
        const selectSelector =
            'body > div > div > div > div > div > div.card-body > form > div:nth-child(1) > div:nth-child(1) > div > div > select';

        await page.waitForSelector(selectSelector, { timeout: 10000 });
        await page.click(selectSelector);

        // Type "F" and press Enter
        await page.keyboard.type('F');
        await page.keyboard.press('Enter');

        log.info('Selected option starting with F');

        // Click submit/search button
        const buttonSelector =
            'body > div > div > div > div > div > div.card-body > form > div:nth-child(3) > div > div > button';

        await Promise.all([
            page.waitForNavigation({ waitUntil: 'networkidle' }),
            page.click(buttonSelector),
        ]);

        log.info('Form submitted');

        // Visit final page
        await page.goto(
            'https://autovrd.com/sample-order.html?user=&season=12&page=1',
            { waitUntil: 'networkidle' }
        );

        log.info('Final page loaded');
    },
});

await crawler.run();
