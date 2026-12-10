class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.analyzePublicSiteAction());
    actions.register(SiteActions.updateQuoteRequestAction());
  }
  static readStateAction() {
    return {
      name: 'get_site_state',
      description: 'Read loaded public business sites, extracted offers with source locators, current deterministic quotes, and partner links on ServiceBridge. Never exposes private browser notes. Call before answering about loaded sites or quotes.',
      effect: 'read',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      execute: SiteActions.readState,
    };
  }
  static readState() {
    if (typeof window !== 'undefined' && window.__serviceBridgeActions && typeof window.__serviceBridgeActions.getState === 'function') {
      return window.__serviceBridgeActions.getState();
    }
    return { ok: true, service: 'ServiceBridge', partnerLink: 'https://lingo-bridge-271272218381.us-central1.run.app', sites: [], quotes: [] };
  }
  static analyzePublicSiteAction() {
    return {
      name: 'analyze_public_site',
      description: 'Fetch and extract service offers, prices, currencies, units, and verbatim source locators from a public http(s) business website URL via /api/fetch-site.',
      effect: 'read',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['url'],
        properties: { url: { type: 'string', minLength: 8, description: 'Public http or https business website URL.' } },
      },
      execute: SiteActions.analyzePublicSite,
    };
  }
  static async analyzePublicSite(args) {
    try {
      if (typeof window !== 'undefined' && window.__serviceBridgeActions && typeof window.__serviceBridgeActions.analyzeUrl === 'function') {
        return await window.__serviceBridgeActions.analyzeUrl(args.url);
      }
      const res = await fetch('/api/fetch-site', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: args.url }) });
      const data = await res.json();
      if (!data.ok) return { ok: false, reason: data.detail || data.code || 'Fetch failed.' };
      return { ok: true, site: data.site };
    } catch (err) {
      return { ok: false, reason: err instanceof Error ? err.message : 'Unable to analyze URL.' };
    }
  }
  static updateQuoteRequestAction() {
    return {
      name: 'update_quote_request',
      description: 'Call it only when the visitor asks to update the quote query or requested quantities (carpet m2 or upholstery items) on the ServiceBridge page.',
      effect: 'write',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          request: { type: 'string', maxLength: 600 },
          carpetAreaM2: { type: 'number', minimum: 0 },
          upholsteryItems: { type: 'integer', minimum: 0 },
        },
      },
      execute: SiteActions.updateQuoteRequest,
    };
  }
  static updateQuoteRequest(args) {
    if (typeof window !== 'undefined' && window.__serviceBridgeActions && typeof window.__serviceBridgeActions.updateRequest === 'function') {
      return window.__serviceBridgeActions.updateRequest(args);
    }
    return { ok: false, reason: 'ServiceBridge workbench is not mounted on this page.' };
  }
}
export const registerActions = SiteActions.registerActions;
