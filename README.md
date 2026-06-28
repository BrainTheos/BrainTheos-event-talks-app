# BigQuery Release Notes Tracker

A beautiful, interactive web application built with **Python Flask** and **Vanilla HTML, CSS, and JS** to fetch, parse, filter, and share Google Cloud BigQuery Release Notes.

## 🚀 Features

- **Granular Update Splitting**: Automatically splits daily updates by change types (`Feature`, `Change`, `Deprecation`, `Announcement`) into individual cards.
- **Smart 10-Minute Cache**: Reduces latency and prevents rate-limiting by caching parsed notes in memory. Serves stale cache gracefully if the live source fails.
- **Dynamic Category & Search Filters**: Instantly filters updates client-side by keywords or change types.
- **X/Twitter Composer Modal**: Integrates a Twitter-style text editor to review and customize updates before tweeting.
- **Twitter-Aware Character Counter**: Simulates Twitter’s `t.co` URL shortener behavior (counting any URL as exactly 23 characters) to guarantee drafts stay under the 280-character limit.
- **Premium Glassmorphic Design**: Sleek dark interface featuring loading skeletons, styled glowing backdrops, and fluid micro-animations.

---

## 📁 Repository Structure

```
bq-releases-notes/
├── app.py                # Flask server, Atom feed scraper & cache manager
├── requirements.txt      # Backend Python dependencies
├── .gitignore            # Git exclusion rules
├── templates/
│   └── index.html        # Glassmorphic dashboard template
└── static/
    ├── app.js            # Client-side filtering, searching, and Twitter composer
    └── style.css         # Modern styling, animations, and typography (Inter)
```

---

## 🛠️ Quick Start

### Prerequisites
Make sure you have **Python 3.12+** installed.

### 1. Set Up Virtual Environment
Initialize a local virtual environment to manage dependencies:
```bash
# Navigate to the project root
cd bq-releases-notes

# Create a virtual environment
python3 -m venv venv

# Activate the environment
source venv/bin/activate
```

### 2. Install Dependencies
Install Flask, Requests, and BeautifulSoup:
```bash
pip install -r requirements.txt
```

### 3. Run the Flask Server
Run the application in development mode:
```bash
python3 app.py
```

### 4. Open in Browser
Visit **[http://127.0.0.1:5001](http://127.0.0.1:5001)** to view the dashboard.

---

## 🔌 API Documentation

### Get Release Notes
Fetches the parsed and sorted list of release updates.

* **Endpoint**: `/api/release-notes`
* **Method**: `GET`
* **Query Parameters**:
  * `refresh` (optional): Set to `true` to bypass the 10-minute cache and force-refresh the RSS feed.
* **Success Response (200 OK)**:
  ```json
  {
    "status": "success",
    "cache_status": "refreshed",
    "last_updated": "2026-06-28T14:59:35.867918",
    "notes": [
      {
        "date": "June 25, 2026",
        "type": "Feature",
        "summary": "You can now use the VECTOR_SEARCH function...",
        "content": "<p>You can now use the <code>VECTOR_SEARCH</code> function...</p>",
        "updated_iso": "2026-06-25T00:00:00-07:00",
        "url": "https://docs.cloud.google.com/bigquery/docs/release-notes#June_25_2026"
      }
    ]
  }
  ```
