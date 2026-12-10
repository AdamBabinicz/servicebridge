import { trustedHtml } from '../runtime/trusted-types.js';

class BridgeActions {
  static EVERY_SITE = ['*'];
  static PAGE = new URL('../', import.meta.url).href;
  static MANIFEST = new URL('../agent-manifest.json', import.meta.url).href;
  static FETCH_API = new URL('../api/fetch-site', import.meta.url).href;

  static registerActions(actions) {
    actions.register(BridgeActions.readStateAction());
    actions.register(BridgeActions.analyzePublicSiteAction());
  }

  static readStateAction() {
    return {
      name: 'get_site_state',
      description: 'Read ServiceBridge public capabilities, supported quote parameters, deterministic pricing policy, and partner links. Changes nothing and exposes no visitor private data.',
      effect: 'read',
      availability: 'bridge',
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      execute: BridgeActions.readState,
    };
  }

  static async readState() {
    let manifest = null;
    let pageTitle = 'ServiceBridge';
    try {
      const mRes = await fetch(BridgeActions.MANIFEST);
      if (mRes.ok) manifest = await mRes.json();
    } catch {}
    if (typeof DOMParser !== 'undefined') {
      try {
        const pRes = await fetch(BridgeActions.PAGE);
        if (pRes.ok) {
          const doc = new DOMParser().parseFromString(trustedHtml(await pRes.text()), 'text/html');
          pageTitle = doc.title || pageTitle;
        }
      } catch {}
    }
    return {
      ok: true,
      service: pageTitle,
      pageUrl: BridgeActions.PAGE,
      partnerLink: 'https://lingo-bridge-271272218381.us-central1.run.app',
      capabilities: ['public_site_offer_extraction', 'deterministic_line_item_quoting', 'source_provenance', 'robots_txt_respect'],
      manifestVersion: manifest && manifest.networks && manifest.networks[0] ? manifest.networks[0].name : 'service_broker',
    };
  }

  static analyzePublicSiteAction() {
    return {
      name: 'analyze_public_site',
      description: 'Extract published service offers, prices, units, and verbatim source locators from a public http(s) business website URL.',
      effect: 'read',
      availability: 'bridge',
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['url'],
        properties: { url: { type: 'string', minLength: 8, description: 'Public http or https business website URL.' } },
      },
      execute: BridgeActions.analyzePublicSite,
    };
  }

  static async analyzePublicSite(args) {
    if (typeof fetch === 'undefined') {
      return { ok: false, reason: 'Fetch is unavailable.' };
    }
    try {
      const res = await fetch(BridgeActions.FETCH_API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: args.url }),
      });
      const data = await res.json();
      if (!data.ok) return { ok: false, reason: data.detail || data.code || 'Fetch failed.' };
      return { ok: true, site: data.site };
    } catch (err) {
      return { ok: false, reason: err instanceof Error ? err.message : 'Unable to analyze URL.' };
    }
  }
}

export const registerActions = BridgeActions.registerActions;
