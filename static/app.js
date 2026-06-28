document.addEventListener('DOMContentLoaded', () => {
  // ==========================================================================
  // STATE MANAGEMENT
  // ==========================================================================
  let allNotes = [];
  let activeCategory = 'all';
  let searchQuery = '';
  let activeNoteForTweet = null;

  // ==========================================================================
  // ELEMENT SELECTORS
  // ==========================================================================
  // Header
  const refreshBtn = document.getElementById('refresh-btn');
  const refreshIcon = document.getElementById('refresh-icon');
  const lastUpdatedText = document.getElementById('last-updated-text');
  const exportCsvBtn = document.getElementById('export-csv-btn');
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const themeIcon = document.getElementById('theme-icon');
  
  // Controls
  const searchInput = document.getElementById('search-input');
  const clearSearchBtn = document.getElementById('clear-search-btn');
  const filterTabs = document.querySelectorAll('.filter-tab');
  const resetFiltersBtn = document.getElementById('reset-filters-btn');
  
  // Status & Main Containers
  const statusBanner = document.getElementById('status-banner');
  const statusMessage = document.getElementById('status-message');
  const closeBannerBtn = document.getElementById('close-banner-btn');
  const skeletonLoader = document.getElementById('skeleton-loader');
  const notesContainer = document.getElementById('notes-container');
  const emptyState = document.getElementById('empty-state');
  
  // Modal Elements
  const tweetModal = document.getElementById('tweet-modal');
  const closeModalBtn = document.getElementById('close-modal-btn');
  const modalCancelBtn = document.getElementById('modal-cancel-btn');
  const modalTweetBtn = document.getElementById('modal-tweet-btn');
  const tweetTextarea = document.getElementById('tweet-textarea');
  const charCounter = document.getElementById('char-counter');
  const tweetWarning = document.getElementById('tweet-warning');

  // ==========================================================================
  // API FETCH & INITIALIZATION
  // ==========================================================================
  async function loadReleaseNotes(forceRefresh = false) {
    // Show loading UI
    skeletonLoader.style.display = 'flex';
    notesContainer.style.display = 'none';
    emptyState.style.display = 'none';
    
    // Disable and animate refresh button
    refreshBtn.disabled = true;
    refreshIcon.classList.add('spinning');
    
    try {
      const url = `/api/release-notes${forceRefresh ? '?refresh=true' : ''}`;
      const response = await fetch(url);
      
      if (!response.ok) {
        throw new Error(`Server returned status: ${response.status}`);
      }
      
      const data = await response.json();
      
      if (data.status === 'success' || data.status === 'warning') {
        allNotes = data.notes || [];
        
        // Update last updated text
        updateLastUpdatedTime(data.last_updated);
        
        if (data.status === 'warning') {
          showStatusBanner(data.message);
        } else {
          hideStatusBanner();
        }
        
        updateCategoryCounts();
        renderNotes();
      } else {
        throw new Error(data.message || 'Unknown server error');
      }
      
    } catch (error) {
      console.error('Error fetching release notes:', error);
      showStatusBanner(`Could not load release notes: ${error.message}. Please try again.`);
      
      if (allNotes.length === 0) {
        notesContainer.style.display = 'none';
        emptyState.style.display = 'flex';
      } else {
        renderNotes(); // fallback to render what we have
      }
    } finally {
      // Re-enable and reset button
      refreshBtn.disabled = false;
      refreshIcon.classList.remove('spinning');
      skeletonLoader.style.display = 'none';
    }
  }

  // ==========================================================================
  // UTILITIES
  // ==========================================================================
  function updateLastUpdatedTime(isoString) {
    if (!isoString) {
      lastUpdatedText.textContent = 'Never';
      return;
    }
    
    try {
      const date = new Date(isoString);
      // Format: Today at 2:30 PM, or June 28, 2026 at 2:30 PM
      const now = new Date();
      const isToday = date.toDateString() === now.toDateString();
      
      const timeStr = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      
      if (isToday) {
        lastUpdatedText.textContent = `Updated today at ${timeStr}`;
      } else {
        const dateStr = date.toLocaleDateString([], { month: 'short', day: 'numeric' });
        lastUpdatedText.textContent = `Updated ${dateStr} at ${timeStr}`;
      }
    } catch (e) {
      lastUpdatedText.textContent = isoString;
    }
  }

  function showStatusBanner(message) {
    statusMessage.textContent = message;
    statusBanner.style.display = 'flex';
  }

  function hideStatusBanner() {
    statusBanner.style.display = 'none';
  }

  // Update counts badge inside each category tab
  function updateCategoryCounts() {
    filterTabs.forEach(tab => {
      const cat = tab.dataset.category;
      let count = 0;
      if (cat === 'all') {
        count = allNotes.length;
      } else {
        count = allNotes.filter(note => note.type.toLowerCase() === cat.toLowerCase()).length;
      }
      
      let badge = tab.querySelector('.filter-count');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'filter-count';
        tab.appendChild(badge);
      }
      badge.textContent = count;
    });
  }

  // Display a floating toast notification in the bottom right corner
  function showToast(message, type = 'success') {
    let container = document.querySelector('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    
    const toast = document.createElement('div');
    toast.className = 'toast';
    
    let iconClass = 'fa-solid fa-circle-check success';
    if (type === 'info') iconClass = 'fa-solid fa-circle-info info';
    if (type === 'warning') iconClass = 'fa-solid fa-circle-exclamation warning';
    
    toast.innerHTML = `
      <i class="${iconClass} toast-icon"></i>
      <span class="toast-message">${message}</span>
    `;
    
    container.appendChild(toast);
    
    // Trigger slide-up animation
    setTimeout(() => toast.classList.add('show'), 50);
    
    // Auto remove toast
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  // Helper to strip HTML tags for plain text summaries
  function stripHtml(html) {
    const tmp = document.createElement("DIV");
    tmp.innerHTML = html;
    return tmp.textContent || tmp.innerText || "";
  }

  // Count tweet characters accurately taking URL shortener (23 chars) into account
  function calculateTweetLength(text) {
    const urlRegex = /https?:\/\/[^\s]+/g;
    const urls = text.match(urlRegex) || [];
    let length = text.length;
    
    urls.forEach(url => {
      length = length - url.length + 23;
    });
    
    return length;
  }

  // Export currently filtered notes to a CSV format and trigger local download
  function exportToCSV() {
    if (allNotes.length === 0) {
      alert("No data available to export.");
      return;
    }
    
    // Get currently active and filtered list of release notes
    const filtered = allNotes.filter(note => {
      const categoryMatches = activeCategory === 'all' || 
                              note.type.toLowerCase() === activeCategory.toLowerCase();
      if (!categoryMatches) return false;
      if (searchQuery) {
        const textContent = (note.type + ' ' + note.date + ' ' + note.summary + ' ' + note.content).toLowerCase();
        return textContent.includes(searchQuery);
      }
      return true;
    });

    if (filtered.length === 0) {
      alert("No filtered release notes available to export.");
      return;
    }

    // Prepare CSV Structure
    const headers = ["Date", "Type", "Summary", "Source URL"];
    const rows = filtered.map(note => [
      note.date,
      note.type,
      note.summary,
      note.url
    ]);

    // Format fields with quotes and handle inner quotes escaping
    const csvContent = [
      headers.map(h => `"${h.replace(/"/g, '""')}"`).join(","),
      ...rows.map(row => row.map(val => `"${(val || '').replace(/"/g, '""')}"`).join(","))
    ].join("\n");

    // Build blob and trigger client download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    
    const dateStr = new Date().toISOString().slice(0, 10);
    link.setAttribute("download", `bq_release_notes_${activeCategory}_${dateStr}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  // ==========================================================================
  // RENDER INTERFACE
  // ==========================================================================
  function renderNotes() {
    // Clear previous items
    notesContainer.innerHTML = '';
    
    // Apply filters
    const filtered = allNotes.filter(note => {
      // Category filter
      const categoryMatches = activeCategory === 'all' || 
                              note.type.toLowerCase() === activeCategory.toLowerCase();
      
      if (!categoryMatches) return false;
      
      // Search query filter
      if (searchQuery) {
        const textContent = (note.type + ' ' + note.date + ' ' + note.summary + ' ' + note.content).toLowerCase();
        return textContent.includes(searchQuery);
      }
      
      return true;
    });
    
    // Show empty state if no matches
    if (filtered.length === 0) {
      notesContainer.style.display = 'none';
      emptyState.style.display = 'flex';
      return;
    }
    
    emptyState.style.display = 'none';
    notesContainer.style.display = 'grid';
    
    // Create card fragments
    const fragment = document.createDocumentFragment();
    
    filtered.forEach((note, index) => {
      const card = document.createElement('article');
      card.className = 'release-card';
      
      // Determine badge class
      let badgeClass = 'badge-default';
      const typeLower = note.type.toLowerCase();
      if (typeLower.includes('feature') || typeLower.includes('new')) {
        badgeClass = 'badge-feature';
      } else if (typeLower.includes('change') || typeLower.includes('update')) {
        badgeClass = 'badge-change';
      } else if (typeLower.includes('deprecation') || typeLower.includes('remove')) {
        badgeClass = 'badge-deprecation';
      } else if (typeLower.includes('announcement') || typeLower.includes('info')) {
        badgeClass = 'badge-announcement';
      }
      
      // Apply type badge color variable to the card for left-border accent
      let badgeColor = 'var(--color-default)';
      if (badgeClass === 'badge-feature') badgeColor = 'var(--color-feature)';
      if (badgeClass === 'badge-change') badgeColor = 'var(--color-change)';
      if (badgeClass === 'badge-deprecation') badgeColor = 'var(--color-deprecation)';
      if (badgeClass === 'badge-announcement') badgeColor = 'var(--color-announcement)';
      card.style.setProperty('--badge-color', badgeColor);
      
      card.innerHTML = `
        <div class="card-header">
          <div class="card-date">
            <i class="fa-regular fa-calendar"></i>
            <span>${note.date}</span>
          </div>
          <span class="badge ${badgeClass}">${note.type}</span>
        </div>
        <div class="card-body">
          ${note.content}
        </div>
        <div class="card-actions">
          <button class="action-btn copy-btn" title="Copy text to clipboard">
            <i class="fa-regular fa-copy"></i> Copy
          </button>
          <button class="action-btn tweet-action-btn" title="Prepare a Tweet for this update">
            <i class="fa-brands fa-x-twitter"></i> Tweet Update
          </button>
        </div>
      `;
      
      // Attach Event Listeners
      const copyBtn = card.querySelector('.copy-btn');
      copyBtn.addEventListener('click', () => copyToClipboard(note, copyBtn));
      
      const tweetBtn = card.querySelector('.tweet-action-btn');
      tweetBtn.addEventListener('click', () => openTweetModal(note));
      
      fragment.appendChild(card);
    });
    
    notesContainer.appendChild(fragment);
  }

  // Clipboard functionality
  function copyToClipboard(note, btn) {
    const rawText = stripHtml(note.content).trim();
    const formattedText = `BigQuery Release Update (${note.date}) - [${note.type}]:\n${rawText}\n\nRead more: ${note.url}`;
    
    navigator.clipboard.writeText(formattedText).then(() => {
      showToast('Update copied to clipboard!', 'success');
    }).catch(err => {
      console.error('Could not copy text: ', err);
      showToast('Could not copy to clipboard. Please copy manually.', 'warning');
    });
  }

  // ==========================================================================
  // TWEET MODAL FUNCTIONS
  // ==========================================================================
  function openTweetModal(note) {
    activeNoteForTweet = note;
    
    // Clean and prepare the summary
    let rawSummary = note.summary;
    if (rawSummary.endsWith('...')) {
      // If server truncated it, let's extract raw text from content directly to get a complete sentence
      rawSummary = stripHtml(note.content).trim();
    }
    
    // Collapse spacing
    rawSummary = rawSummary.replace(/\s+/g, ' ');
    
    // Template: "BigQuery Update (Date) - Type: [Summary] [URL]"
    const prefix = `BigQuery Update (${note.date}) - ${note.type}: `;
    const suffix = `\n\n${note.url}`;
    
    // Calculate character allowance
    // Twitter link is always 23 chars. Newlines are 1 char each.
    const urlLength = 23;
    const prefixLen = prefix.length;
    const suffixLen = 2 + urlLength; // 2 newlines + link
    
    const maxSummaryLen = 280 - prefixLen - suffixLen;
    
    let summaryText = rawSummary;
    if (summaryText.length > maxSummaryLen) {
      summaryText = summaryText.substring(0, maxSummaryLen - 3) + '...';
    }
    
    // Compose initial tweet
    const fullTweet = `${prefix}${summaryText}${suffix}`;
    tweetTextarea.value = fullTweet;
    
    // Update counter
    updateTweetCharCount();
    
    // Display Modal
    tweetModal.style.display = 'flex';
    document.body.style.overflow = 'hidden'; // Lock background scroll
    tweetTextarea.focus();
    // Put cursor at the end of the text
    tweetTextarea.setSelectionRange(tweetTextarea.value.length, tweetTextarea.value.length);
  }

  function closeTweetModal() {
    tweetModal.style.display = 'none';
    document.body.style.overflow = ''; // Unlock background scroll
    activeNoteForTweet = null;
  }

  function updateTweetCharCount() {
    const text = tweetTextarea.value;
    const length = calculateTweetLength(text);
    
    charCounter.textContent = length;
    
    // Update classes based on remaining characters
    const counterWrapper = charCounter.parentElement;
    counterWrapper.classList.remove('warning', 'danger');
    tweetWarning.style.display = 'none';
    modalTweetBtn.disabled = false;
    
    if (length > 280) {
      counterWrapper.classList.add('danger');
      tweetWarning.style.display = 'flex';
      modalTweetBtn.disabled = true;
    } else if (length > 250) {
      counterWrapper.classList.add('warning');
    }
  }

  function sendTweet() {
    const tweetText = tweetTextarea.value;
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
    
    // Open in a new tab/window
    window.open(twitterUrl, '_blank', 'noopener,noreferrer');
    closeTweetModal();
  }

  // ==========================================================================
  // EVENT LISTENERS
  // ==========================================================================
  
  // Refresh Button
  refreshBtn.addEventListener('click', () => loadReleaseNotes(true));
  
  // Export CSV Button
  exportCsvBtn.addEventListener('click', exportToCSV);

  // Theme Toggle Button
  themeToggleBtn.addEventListener('click', toggleTheme);
  
  // Search Box
  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value.trim().toLowerCase();
    clearSearchBtn.style.display = searchQuery ? 'block' : 'none';
    renderNotes();
  });
  
  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    searchQuery = '';
    clearSearchBtn.style.display = 'none';
    searchInput.focus();
    renderNotes();
  });
  
  // Category tabs
  filterTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      filterTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      activeCategory = tab.dataset.category;
      renderNotes();
    });
  });
  
  // Reset Filters Button (Empty State)
  resetFiltersBtn.addEventListener('click', () => {
    searchInput.value = '';
    searchQuery = '';
    clearSearchBtn.style.display = 'none';
    
    filterTabs.forEach(t => t.classList.remove('active'));
    document.getElementById('tab-all').classList.add('active');
    activeCategory = 'all';
    
    renderNotes();
  });
  
  // Banner Close
  closeBannerBtn.addEventListener('click', hideStatusBanner);
  
  // Tweet Modal Close & Actions
  closeModalBtn.addEventListener('click', closeTweetModal);
  modalCancelBtn.addEventListener('click', closeTweetModal);
  modalTweetBtn.addEventListener('click', sendTweet);
  tweetTextarea.addEventListener('input', updateTweetCharCount);
  
  // Close modal when clicking outside modal container
  tweetModal.addEventListener('click', (e) => {
    if (e.target === tweetModal) {
      closeTweetModal();
    }
  });
  
  // Document level keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    const activeEl = document.activeElement;
    const isInput = activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable;

    // Escape to close tweet modal
    if (e.key === 'Escape' && tweetModal.style.display === 'flex') {
      closeTweetModal();
    }
    
    // '/' to focus search input
    if (e.key === '/' && !isInput) {
      e.preventDefault();
      searchInput.focus();
      searchInput.select();
    }
  });

  // Theme Toggle Actions
  function toggleTheme() {
    const isLight = document.body.classList.toggle('light-theme');
    localStorage.setItem('theme', isLight ? 'light' : 'dark');
    themeIcon.className = isLight ? 'fa-solid fa-moon' : 'fa-solid fa-sun';
  }

  function initTheme() {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'light') {
      document.body.classList.add('light-theme');
      themeIcon.className = 'fa-solid fa-moon';
    } else {
      document.body.classList.remove('light-theme');
      themeIcon.className = 'fa-solid fa-sun';
    }
  }

  // ==========================================================================
  // INITIAL STARTUP
  // ==========================================================================
  initTheme();
  loadReleaseNotes(false);
});
