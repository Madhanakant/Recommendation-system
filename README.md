# Honest Recommendation System

An e-commerce recommendation prototype that aims to recommend products based on a shopper's needs, product relevance, quality indicators and value — rather than allowing popularity or rating count alone to dominate the ranking.

## Problem
A popular product is not necessarily the right product for every shopper. Products with fewer reviews can also be overlooked by popularity-driven ranking, even when their features and price make them a good match.

## Proposed Solution
The application uses a multi-factor scoring approach to rank products and explain why each recommendation appears.

The prototype combines four dimensions:
- **Relevance (40%):** match between the shopper's search, category, selected features and product details.
- **Quality (25%):** product quality indicators, available rating evidence and verification information.
- **Value (20%):** budget fit and relative price/value within a product category.
- **Confidence (15%):** completeness of product information, rating evidence and verification signals.

The score is intended to support transparent comparison. A product with few or no ratings can still be considered using available product information, while its evidence level is shown separately.

## Features
- Product discovery and category browsing
- Search and preference-based filtering
- Budget, feature and specification preferences
- Explainable recommendation ranking
- Evidence labels for rating availability
- Hidden-gem discovery
- Product comparison
- Saved products, cart and order views
- Feedback that can adjust relevance for products with similar tags
- Trust Lab for exploring ranking behaviour

## Technology
- HTML5
- CSS3
- Vanilla JavaScript
- Browser localStorage

## Run Locally
The current version is a static browser application and does not require a package installation.

```bash
git clone https://github.com/Madhanakant/Recommendation-system.git
cd Recommendation-system
npx serve .
```

Open the local URL printed by the server. You can also open `index.html` directly for basic usage.

## Main Files
- `index.html` — application structure and page sections
- `style.css` — styling and responsive layout
- `script.js` — preference handling, scoring, ranking and shopping interactions
- `products.js` — product catalogue data
- `trust-lab.js` — Trust Lab functionality

## How the Ranking Works
The JavaScript scoring logic calculates relevance, quality, value and confidence components, then combines them using the configured weights. Rating evidence is treated as one input rather than as the only measure of product quality.

## Limitations
- The included product catalogue and evidence are prototype data, not independently verified market data.
- The scoring weights are design choices for demonstration and have not been validated through a formal user study.
- localStorage stores data in the current browser; it does not synchronise accounts across devices.
- A production deployment would require a backend, trusted product/review data sources and proper user authentication.

## Future Improvements
- Connect a verified product catalogue and review source
- Add a backend API and persistent database
- Introduce user accounts and cross-device preferences
- Evaluate recommendation quality with real user feedback
- Add transparent evidence provenance for product attributes

---
Developed by **Madhanakant**.
