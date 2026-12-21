# Sales funnel experiment

Deploy the backend, Admin and public website together using the existing EDEN_API_URL connections and Admin API key. The first save in Admin creates the sales_funnel_config and sales_funnel_leads tables. Both belong to the experiment. The API service’s MySQL account needs the table-creation permission described in the main README. An installation with no experiment settings serves the existing homepage. The website also serves it if the experiment settings endpoint is unavailable.

Open **Admin → Sales Funnel** to choose the active season, set public contact and coverage details, edit service copy and set availability. The homepage switch takes effect on the next request. Direct links such as /projects and /services still open their original pages. Experimental pages live under /sales-funnel/, with a sitemap at /sales-funnel/sitemap.xml while the experiment is on. Set SALES_FUNNEL_PUBLIC_URL on the website server if the canonical public origin differs from the hostname received by the app.

Estimate requests appear in **Sales Funnel → Lead queue**. The queue stores guest contacts, quote details, optional photos, attribution and sales history. SMTP notifications use the backend’s EDEN_SMTP_URL, EDEN_EMAIL_FROM and EDEN_ADMIN_EMAIL. The customer receives a reference on screen. Notification failures can be retried from the lead record.

Turning the switch off restores the original homepage and closes experimental public pages and submissions. Admin continues to show collected leads. To uninstall the experiment, turn it off and remove the website proxy, sales-funnel route, sales-experiment assets, funnel Admin pages and navigation link, and backend funnel routes and module. Back up any lead records before later removing the experiment tables.

Review the draft service list and set your phone number, actual coverage and availability in Admin. The winter photo illustrates snow clearing in Québec City and was published under CC0. [Winter photograph](https://commons.wikimedia.org/wiki/File:Snowplow_clearing_snow_in_Quebec_City_in_2023.jpg)
