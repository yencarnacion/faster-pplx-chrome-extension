// content.js - Injected into every webpage
// Modular functions
function fetchSettings() {
  return fetch('http://localhost:8080/api/settings')
    .then(response => {
      if (!response.ok) throw new Error('Failed to fetch settings');
      return response.text();
    })
    .then(yamlText => {
      const settings = jsyaml.load(yamlText);
      return settings.pplx_queries || [];
    })
    .catch(err => {
      console.error('Error fetching settings:', err);
      return [];
    });
}
function injectToolbar(queries) {
  const toolbar = document.createElement('div');
  toolbar.style.position = 'fixed';
  toolbar.style.top = '0';
  toolbar.style.left = '0';
  toolbar.style.width = '100%';
  toolbar.style.height = '40px';
  toolbar.style.backgroundColor = 'rgba(255, 255, 255, 0.5)';
  toolbar.style.zIndex = '9999';
  toolbar.style.display = 'flex';
  toolbar.style.alignItems = 'center';
  toolbar.style.padding = '0 10px';
  toolbar.style.transition = 'background-color 0.3s';
  toolbar.style.backdropFilter = 'blur(5px)';
  toolbar.addEventListener('mouseenter', () => {
    toolbar.style.backgroundColor = 'rgba(255, 255, 255, 0.9)';
  });
  toolbar.addEventListener('mouseleave', () => {
    toolbar.style.backgroundColor = 'rgba(255, 255, 255, 0.5)';
  });
  const select = document.createElement('select');
  select.style.marginRight = '10px';
  queries.forEach(query => {
    const option = document.createElement('option');
    option.value = JSON.stringify(query);
    option.textContent = query.label;
    select.appendChild(option);
  });
  chrome.storage.local.get('lastQuery', (data) => {
    if (data.lastQuery) {
      select.value = data.lastQuery;
    }
  });
  select.addEventListener('change', () => {
    chrome.storage.local.set({ lastQuery: select.value });
  });
  const sendBtn = document.createElement('button');
  sendBtn.textContent = 'Send';
  sendBtn.style.padding = '5px 10px';
  sendBtn.style.backgroundColor = '#007bff';
  sendBtn.style.color = 'white';
  sendBtn.style.border = 'none';
  sendBtn.style.cursor = 'pointer';
  sendBtn.addEventListener('click', () => sendContent(select.value));
  toolbar.appendChild(select);
  toolbar.appendChild(sendBtn);
  document.body.style.paddingTop = '40px';
  document.body.insertBefore(toolbar, document.body.firstChild);
}
function extractContent() {
  try {
    return document.body.innerText.trim() || '';
  } catch (err) {
    console.error('Error extracting content:', err);
    return '';
  }
}
function extractFullPage() {
  try {
    return document.documentElement.outerHTML || '';
  } catch (err) {
    console.error('Error extracting content:', err);
    return '';
  }
}
async function sendContent(selectedQuery) {
  const query = JSON.parse(selectedQuery);
  const content = extractContent();
  if (!content) {
    showTooltip('No content to send');
    return;
  }
  let resolvedPrompt;
  switch (query.type) {
    case 'template':
      let placeholderContent = content;
      if (query.label === 'Filing Takeaways') {
        placeholderContent = extractFullPage();
      }
      resolvedPrompt = query.prompt.replace(new RegExp(`\{\{${query.placeholder}\}\}`, 'g'), placeholderContent);
      break;
    case 'fixed':
      resolvedPrompt = query.prompt;
      break;
    case 'custom':
      resolvedPrompt = prompt('Enter custom query:') || content;
      break;
    default:
      showTooltip('Invalid query type');
      return;
  }
  const response = await fetch('http://localhost:8080/api/run-pplx-queries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ queries: [resolvedPrompt] })
  });
  if (!response.ok) {
    showTooltip('Server error');
    return;
  }
  // Wait for the full stream to complete
  const reader = response.body.getReader();
  while (true) {
    const { done } = await reader.read();
    if (done) break;
  }
  showTooltip('Sent successfully - redirecting to dashboard...');
  // Send message to background to update tab
  chrome.runtime.sendMessage({
    action: 'updateTab',
    url: 'http://localhost:8080/#pplx'
  });
}
function showTooltip(message) {
  const tooltip = document.createElement('div');
  tooltip.textContent = message;
  tooltip.style.position = 'fixed';
  tooltip.style.bottom = '10px';
  tooltip.style.right = '10px';
  tooltip.style.padding = '10px';
  tooltip.style.backgroundColor = 'black';
  tooltip.style.color = 'white';
  tooltip.style.opacity = '0.9';
  tooltip.style.transition = 'opacity 0.3s';
  document.body.appendChild(tooltip);
  setTimeout(() => {
    tooltip.style.opacity = '0';
    setTimeout(() => document.body.removeChild(tooltip), 300);
  }, 3000);
}
// Init
fetchSettings().then(queries => {
  if (queries.length > 0) {
    injectToolbar(queries);
  } else {
    console.log('No queries found');
  }
}).catch(err => console.error(err));
