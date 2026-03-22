// popup.js

document.addEventListener('DOMContentLoaded', () => {
  const btnScan = document.getElementById('btnScan')
  const btnDownload = document.getElementById('btnDownload')
  const status = document.getElementById('status')

  // 1. 扫描列表
  btnScan.addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })

    chrome.tabs.sendMessage(tab.id, { action: 'startExtraction' }, response => {
      if (chrome.runtime.lastError || !response || !response.success) {
        status.innerText = '未找到日记列表，请确保已点击进入‘日志’频道'
      } else {
        status.innerText = `成功识别出 ${response.data.length} 篇日志`
        btnDownload.disabled = false
      }
    })
  })

  // 2. 开始抓取详情并下载
  btnDownload.addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    chrome.tabs.sendMessage(tab.id, { action: 'batchDownload' }, response => {
      status.innerText = '自动抓取中，请勿关闭或操作页面...'
      btnDownload.disabled = true
    })
  })
})
