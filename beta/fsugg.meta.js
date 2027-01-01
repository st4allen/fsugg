// ==UserScript==
// @name         FSUGG
// @namespace    https://github.com/st4allen/fsugg
// @version      27.1.4-beta.80
// @description  【FSUGG】 FC27 Web App 社区增强：库存/积分 SBC 求解、自动开包、溢价物品清单、转会价格与锁卡保护
// @author       st4allen / 主打心平气和; based on FSU by Futcd_kcka
// @copyright    Original work by Futcd_kcka (FSU)
// @copyright    Modified and maintained by st4allen（主打心平气和）, 2026
// @homepageURL  https://github.com/st4allen/fsugg
// @supportURL   https://github.com/st4allen/fsugg/issues
// @source       https://github.com/st4allen/fsugg
// @match        https://www.ea.com/ea-sports-fc/ultimate-team/web-app/*
// @match        https://www.easports.com/*/ea-sports-fc/ultimate-team/web-app/*
// @match        https://www.ea.com/*/ea-sports-fc/ultimate-team/web-app/*
// @match        https://www.easysbc.io/evolutions*
// @match        https://www.futbin.com/*
// @match        https://www.fut.gg/*
// @require      https://s4.zstatic.net/ajax/libs/lodash.js/4.17.21/lodash.min.js
// @require      https://cdnjs.cloudflare.com/ajax/libs/lodash.js/4.17.21/lodash.min.js
// @icon         data:image/png;base64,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
// @grant        GM_addStyle
// @grant        GM_openInTab
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @connect      *
// @connect      ea.com
// @connect      futbin.com
// @connect      futbin.org
// @connect      futcd.com
// @connect      futnext.com
// @connect      fut.gg
// @connect      www.fut.gg
// @connect      pages.dev
// @license      MIT
// @run-at       document-end
// @downloadURL  https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/beta/fsugg.user.js
// @updateURL    https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/beta/fsugg.meta.js
// ==/UserScript==
