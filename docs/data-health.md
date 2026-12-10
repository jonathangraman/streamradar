# Data reliability operations

The **Data health** GitHub Actions workflow runs twice a day (11:17 and 23:17 UTC), and can be run on demand. Its job summary is the operator dashboard: version, provider catalogs, ratings, trend feed, league-specific schedule counts, missing broadcasts, retrieval freshness, ZIP samples and each manual offer correction. Red checks fail the workflow; amber checks are annotations for review. GitHub workflow-failure notifications depend on your account/repository settings. Scheduled runs only start after the workflow is on the default branch. This repository is public: reports intentionally contain only public synthetic data and are not a confidential admin portal. No quota/billing logs are included. The checks do not independently certify all streaming offers.

## NFL

The official viewing guide is https://www.nfl.com/ways-to-watch . The app labels unverified CBS/FOX listings as expected and links to that guide. The existing Week 14 sample expires automatically. Operators may supply multiple reviewed weeks through the server-only NFL_COVERAGE_JSON variable, using {"weeks":[{"date":"YYYY-MM-DD","expiresAt":"ISO UTC timestamp","checkedAt":"ISO UTC timestamp","zipToDma":{},"markets":{}}]}; each record uses the existing assignment schema. Only valid current records are selected. Never populate a game from a guessed matchup, and do not mark a network complete unless the entire local slate is verified. No authorized automated regional feed is configured. Schedule feed success alone does not verify local rights.

## MLB

MLB's official ZIP lookup: https://www.mlb.com/live-stream-games/subscribe#zipcode . Under Sports, save the viewing ZIP, open MLB blackout territory, check the official tool, and select its exact team list. Empty is allowed only after explicit confirmation. The selection stays local to the device and expires after 30 days. MLB.TV rows are filtered for those teams regardless of home/away; known opponent-only regional streams are removed and national broadcasts remain listed with their own restrictions. No guessed territory or automatic lookup is used. If the data is absent or expires, the app does not claim that the ZIP is unblocked. MLB integration uses schedule fixtures for offseason verification; live regular-season validation remains pending.

## Release

Merge only after regression and browser QA. The report can be evaluated before merge using the feature branch's workflow, which probes the existing public production endpoints; it does not validate the new preview.
