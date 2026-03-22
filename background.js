// background.js

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'downloadLog') {
    // 将内容转为 Data URL
    const blob = new Blob([message.content], { type: 'text/markdown;charset=utf-8' })
    const reader = new FileReader()

    reader.onload = function () {
      chrome.downloads.download({
        url: reader.result,
        filename: 'Qzone_Backup/' + message.filename, // 存入专门文件夹
        conflictAction: 'uniquify', // 如果文件名重复则自动重命名
        saveAs: false
      })
    }
    reader.readAsDataURL(blob)
  }
})
