import { BADGE_CONFIG, DNR_RULE_IDS } from '@shared/config/constants';
import { IG_CDN_DOMAINS, IG_ORIGIN, IG_PATTERNS } from '@shared/config/instagram';
import type { StoryVaultSettings } from '@shared/storage/settings';

const NO_TAB = -1;

type Dnr = typeof chrome.declarativeNetRequest;
const BLOCK = 'block' as Dnr['RuleActionType']['BLOCK'];
const MODIFY_HEADERS = 'modifyHeaders' as Dnr['RuleActionType']['MODIFY_HEADERS'];
const REMOVE = 'remove' as Dnr['HeaderOperation']['REMOVE'];
const SET = 'set' as Dnr['HeaderOperation']['SET'];
const XHR = 'xmlhttprequest' as Dnr['ResourceType']['XMLHTTPREQUEST'];
const OTHER = 'other' as Dnr['ResourceType']['OTHER'];

function cdnRefererRule(): chrome.declarativeNetRequest.Rule {
  return {
    id: DNR_RULE_IDS.cdnReferer,
    priority: 1,
    action: {
      type: MODIFY_HEADERS,
      requestHeaders: [
        { header: 'origin', operation: REMOVE },
        { header: 'referer', operation: SET, value: IG_ORIGIN },
      ],
    },
    condition: {
      tabIds: [NO_TAB],
      requestDomains: [...IG_CDN_DOMAINS],
      resourceTypes: [XHR, OTHER],
    },
  };
}

function storySeenBlockRule(): chrome.declarativeNetRequest.Rule {
  return {
    id: DNR_RULE_IDS.storySeenBlock,
    priority: 1,
    action: { type: BLOCK },
    condition: {
      regexFilter: IG_PATTERNS.dnrSeenRegex,
      resourceTypes: [XHR, OTHER],
    },
  };
}

export function syncActionBadge(anonOn: boolean): void {
  try {
    chrome.action.setBadgeText({ text: anonOn ? BADGE_CONFIG.anonText : '' });
    chrome.action.setTitle({
      title: anonOn ? BADGE_CONFIG.titleOn : BADGE_CONFIG.titleOff,
    });
    if (anonOn) {
      chrome.action.setBadgeBackgroundColor({ color: BADGE_CONFIG.anonBgColor });
      chrome.action.setBadgeTextColor({ color: BADGE_CONFIG.anonTextColor });
    }
  } catch (e) {
    console.warn('[StoryVault] badge sync failed', e);
  }
}

export async function syncNetworkRules(s: StoryVaultSettings): Promise<void> {
  await chrome.declarativeNetRequest
    .updateSessionRules({ removeRuleIds: [DNR_RULE_IDS.cdnReferer], addRules: [cdnRefererRule()] })
    .catch((e) => console.warn('[StoryVault] CDN rule failed', e));

  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [DNR_RULE_IDS.storySeenBlock],
    addRules: s['stories.anon'] ? [storySeenBlockRule()] : [],
  });
}
