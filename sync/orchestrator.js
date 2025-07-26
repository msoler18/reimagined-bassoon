/**
 * @file orchestrator.js
 * @description Central controller to manage and run different provider synchronization tasks.
 */

const CdoAdapter = require('./adapters/CdoAdapter');
const ShopifyAdapter = require('./adapters/ShopifyAdapter');
const MarpicoAdapter = require('./adapters/MarpicoAdapter'); 


class Orchestrator {
    /**
     * Runs the synchronization task for a specific provider.
     * This method is designed to be called in a non-blocking way.
     * @param {string} providerName - The name of the provider to sync (e.g., 'cdo').
     * @param {object} io - The main socket.io server instance.
     */
    static async run(providerName, io) {
        // Find the specific socket of the client who initiated the request.
        // Note: This simple approach gets the first connected socket. It works well
        // for a single-admin system. For a multi-admin system, you would use socket.io rooms.
        const firstSocket = io.sockets.sockets.values().next().value;

        if (!firstSocket) {
            console.error('[Orchestrator] Cannot run sync: No admin client is connected via WebSocket.');
            return;
        }

        let adapter;

        try {
            switch (providerName.toLowerCase()) {
                case 'cdo':
                    adapter = new CdoAdapter(firstSocket);
                    break;
                case 'shopify':
                    adapter = new ShopifyAdapter(firstSocket);
                    break;
                case 'marpico':
                    adapter = new MarpicoAdapter(firstSocket);
                    break;
                default:
                    firstSocket.emit('log', {
                        provider: 'System',
                        message: `Error: Provider '${providerName}' is not a valid or implemented adapter.`,
                        level: 'error',
                        timestamp: new Date().toISOString()
                    });
                    console.error(`[Orchestrator] Invalid provider specified: ${providerName}`);
                    return;
            }

            if (adapter) {
                await adapter.synchronize();
            }

        } catch (error) {
            console.error(`[Orchestrator] A critical error occurred during the orchestration for ${providerName}:`, error);
            firstSocket.emit('log', {
                provider: 'System',
                message: `A fatal error occurred: ${error.message}`,
                level: 'error',
                timestamp: new Date().toISOString()
            });
        }
    }
}

module.exports = Orchestrator;