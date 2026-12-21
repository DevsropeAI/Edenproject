# Sales funnel experiment

Deploy the standalone Next.js app from the **funnel** directory. Install with npm ci, build with npm run build, and start with npm start. Point the new domain to that app. Set EDEN_API_URL to the existing backend API and SALES_FUNNEL_PUBLIC_URL to the new domain in both the funnel and Admin deployments. The funnel uses the backend’s public API and does not require the Admin API key.

Rebuild and deploy **qualitycopilotwebsite** once to remove its former homepage switch. Rebuild and deploy **Admin** so its website and campaign links point to the new domain. On the funnel domain, the homepage is at /, service pages are at /sales-funnel/, and the sitemap is at /sales-funnel/sitemap.xml. Set QC_PUBLIC_WEBSITE_URL in the funnel app to point the portfolio link to a different website.

Estimate requests appear in **Sales Funnel → Lead queue**. The queue stores guest contacts, quote details, optional photos, attribution and sales history. SMTP notifications use the backend’s EDEN_SMTP_URL, EDEN_EMAIL_FROM and EDEN_ADMIN_EMAIL. The customer receives a reference on screen. Notification failures can be retried from the lead record.

In **Admin → Sales Funnel**, the switch controls access to the funnel domain. Turning it off pauses public pages and quote submissions on that domain. Admin continues to show collected leads. The existing backend and its sales_funnel_config and sales_funnel_leads tables are shared with the new app, so existing enquiries stay in the same queue.

Review the draft service list and set your phone number, actual coverage and availability in Admin. The winter photo illustrates snow clearing in Québec City and was published under CC0. [Winter photograph](https://commons.wikimedia.org/wiki/File:Snowplow_clearing_snow_in_Quebec_City_in_2023.jpg)
