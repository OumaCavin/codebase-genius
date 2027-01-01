/**
 * Durable Object that stores the analysis workflows.
 *
 * Worker isolates are ephemeral and are not shared between requests, so the
 * in-memory map cannot be relied on for the follow up status and download
 * calls. This durable object keeps the generated documentation available for
 * the lifetime of the workflow.
 */

const STORAGE_PREFIX = "workflow:";

export class WorkflowStore {
  /**
   * @param {{storage: {get: Function, put: Function, delete: Function}}} state
   */
  constructor(state) {
    this.state = state;
  }

  /**
   * Handle the workflow storage requests.
   *
   * @param {Request} request
   */
  async fetch(request) {
    const url = new URL(request.url);
    const id = url.pathname.split("/").filter(Boolean).pop();

    if (request.method === "PUT") {
      const payload = await request.json();
      await this.state.storage.put(`${STORAGE_PREFIX}${id}`, payload);
      return jsonResponse({ success: true });
    }

    if (request.method === "GET") {
      const stored = await this.state.storage.get(`${STORAGE_PREFIX}${id}`);
      if (!stored) {
        return jsonResponse({ success: false, error: "Workflow not found." }, 404);
      }
      return jsonResponse(stored);
    }

    if (request.method === "DELETE") {
      await this.state.storage.delete(`${STORAGE_PREFIX}${id}`);
      return jsonResponse({ success: true });
    }

    return jsonResponse({ success: false, error: "Method not allowed." }, 405);
  }
}

/**
 * Build a JSON response for the durable object.
 */
function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}