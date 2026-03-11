/**
 * @file adminSync.js
 * @description Admin-only routes for triggering data synchronization tasks.
 */

const express = require('express');
const router = express.Router();
const Orchestrator = require('../sync/orchestrator');

// IMPORTANT: Use your actual admin JWT verification middleware here.
const adminAuthMiddleware = require('../middlewares/authMiddleware');

/**
 * @route POST /api/admin/sync/:provider
 * @description Triggers a synchronization process for a given provider.
 * This endpoint immediately returns a 202 Accepted response, and the actual
 * synchronization runs in the background. Progress is reported via WebSockets.
 * @access Private (Admin only)
 */
router.post('/sync/:provider', adminAuthMiddleware, (req, res) => {
    const provider = req.params.provider;
    const io = req.app.get('socketio');

    // Immediately send a response to the client to prevent HTTP timeout.
    res.status(202).json({
        message: `Synchronization task for provider '${provider}' has been accepted and is starting.`
    });

    // Emit first log so frontend gets real-time feedback (evita depender solo del adapter).
    const firstLog = {
        provider: 'System',
        message: `Sincronización '${provider}' iniciada. Espera los logs en tiempo real...`,
        level: 'info',
        timestamp: new Date().toISOString()
    };
    io.emit('log', firstLog);

    // Run the long-running task in the background.
    Orchestrator.run(provider, io);
});

module.exports = router;