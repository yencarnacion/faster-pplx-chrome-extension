chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'updateTab') {
    chrome.tabs.update(sender.tab.id, { url: message.url });
  }
});
