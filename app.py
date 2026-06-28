import os
import time
import datetime
import urllib.parse
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request
import requests
from bs4 import BeautifulSoup

app = Flask(__name__)

# Feed URL
FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache
cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_TIMEOUT = 600 # 10 minutes

def parse_entry_content(date, url, content_html):
    soup = BeautifulSoup(content_html, 'html.parser')
    
    # Make all relative links absolute
    for a in soup.find_all('a', href=True):
        href = a['href']
        if href.startswith('/') or not href.startswith('http'):
            a['href'] = urllib.parse.urljoin("https://cloud.google.com", href)
            
    headers = soup.find_all(['h3', 'h4'])
    
    if not headers:
        plain_text = soup.get_text().strip()
        # Collapse multiple whitespace
        plain_text = " ".join(plain_text.split())
        return [{
            'date': date,
            'url': url,
            'type': 'Announcement',
            'content': str(soup),
            'summary': plain_text[:250] + '...' if len(plain_text) > 250 else plain_text
        }]
        
    updates = []
    
    # Check if there is any content before the first header (e.g. general info)
    first_header = headers[0]
    intro_content = []
    for sibling in first_header.previous_siblings:
        intro_content.append(sibling)
    if intro_content:
        intro_content.reverse()
        intro_soup = BeautifulSoup("", 'html.parser')
        for item in intro_content:
            intro_soup.append(item)
        intro_text = intro_soup.get_text().strip()
        if intro_text:
            intro_text = " ".join(intro_text.split())
            updates.append({
                'date': date,
                'url': url,
                'type': 'Announcement',
                'content': str(intro_soup),
                'summary': intro_text[:250] + '...' if len(intro_text) > 250 else intro_text
            })
            
    # Process each header segment
    for header in headers:
        header_text = header.get_text().strip()
        header_content = []
        
        sibling = header.next_sibling
        while sibling and sibling not in headers:
            header_content.append(sibling)
            sibling = sibling.next_sibling
            
        update_soup = BeautifulSoup("", 'html.parser')
        for item in header_content:
            update_soup.append(item)
            
        plain_text = update_soup.get_text().strip()
        plain_text = " ".join(plain_text.split())
        
        updates.append({
            'date': date,
            'url': url,
            'type': header_text,
            'content': str(update_soup),
            'summary': plain_text[:250] + '...' if len(plain_text) > 250 else plain_text
        })
        
    return updates

def fetch_and_parse_notes():
    response = requests.get(FEED_URL, timeout=15)
    response.raise_for_status()
    
    # Parse XML
    root = ET.fromstring(response.content)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = root.findall('atom:entry', ns)
    all_updates = []
    
    for entry in entries:
        title = entry.find('atom:title', ns)
        title_text = title.text.strip() if title is not None else "Unknown Date"
        
        updated = entry.find('atom:updated', ns)
        updated_text = updated.text.strip() if updated is not None else ""
        
        # Parse link
        link = 'https://cloud.google.com/bigquery/docs/release-notes'
        for l_tag in entry.findall('atom:link', ns):
            if l_tag.attrib.get('rel') == 'alternate' or not l_tag.attrib.get('rel'):
                link = l_tag.attrib.get('href')
                break
                
        content = entry.find('atom:content', ns)
        content_html = content.text if content is not None else ""
        
        if content_html:
            entry_updates = parse_entry_content(title_text, link, content_html)
            for u in entry_updates:
                # Add raw updated datetime string for sorting
                u['updated_iso'] = updated_text
                all_updates.append(u)
                
    # Sort updates by updated_iso descending (newest first)
    all_updates.sort(key=lambda x: x.get('updated_iso', ''), reverse=True)
    
    return all_updates

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    current_time = time.time()
    
    if force_refresh or not cache['data'] or (current_time - cache['last_fetched'] > CACHE_TIMEOUT):
        try:
            notes = fetch_and_parse_notes()
            cache['data'] = notes
            cache['last_fetched'] = current_time
            status = "refreshed"
        except Exception as e:
            # If fetch fails but we have cached data, return cached data with warning
            if cache['data']:
                return jsonify({
                    "status": "warning",
                    "message": f"Failed to refresh data: {str(e)}. Displaying cached data.",
                    "last_updated": datetime.datetime.fromtimestamp(cache['last_fetched']).isoformat(),
                    "notes": cache['data']
                })
            else:
                return jsonify({
                    "status": "error",
                    "message": f"Failed to fetch release notes: {str(e)}"
                }), 500
    else:
        status = "cached"
        
    return jsonify({
        "status": "success",
        "cache_status": status,
        "last_updated": datetime.datetime.fromtimestamp(cache['last_fetched']).isoformat(),
        "notes": cache['data']
    })

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5001)
