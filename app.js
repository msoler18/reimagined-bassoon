require('dotenv').config({
  path: process.env.NODE_ENV === 'production' ? './.env.production' : './.env',
});

// Node.js core modules
const http = require('http'); // Required for socket.io

// 3rd party modules
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const { Server } = require('socket.io'); // Import Server from socket.io

// Local modules
require('./models/associations');
const sequelize = require('./config/database');

// Route imports
const productRoutes = require('./routes/products');
const authRoutes = require('./routes/auth');
const adminAuthRoutes = require('./routes/adminAuth');
const categoryRoutes = require('./routes/category');
const quotationRoutes = require('./routes/quotation');
const sitemapRouter = require('./routes/sitemap');
const adminSyncRoutes = require('./routes/adminSync');
const adminProductRoutes = require('./routes/adminProducts');
const pricingRuleRoutes = require('./routes/pricingRules');
const categoryMappingRoutes = require('./routes/categoryMappings');

const app = express();
const server = http.createServer(app); // <-- Create an HTTP server from the Express app

// Configure Socket.io
const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL || "http://localhost:2000", // Use a variable for your frontend URL
    methods: ["GET", "POST"]
  },
  transports: ['websocket', 'polling'] 
});

// Make the io instance accessible to our routes
app.set('socketio', io);

// Socket.io connection listener
io.on('connection', (socket) => {
  console.log('Admin client connected via WebSocket:', socket.id);
  // This is a great place to join rooms if you have multiple admins in the future
  socket.on('disconnect', () => {
    console.log('Admin client disconnected:', socket.id);
  });
});


const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// API Routes
app.use('/api/products', productRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminAuthRoutes);
app.use('/api', categoryRoutes);
app.use('/api/quotation', quotationRoutes);
app.use('/api/admin', adminSyncRoutes);
app.use('/api/admin/products', adminProductRoutes);
app.use('/api/admin/pricing-rules', pricingRuleRoutes);
app.use('/api/admin/category-mappings', categoryMappingRoutes);
app.use('/', sitemapRouter);

// Start the server
server.listen(PORT, () => { 
  console.log(`Server running on port ${PORT}`);
  sequelize
    .authenticate()
    .then(() => {
      console.log('Connected to the database successfully.');
    })
    .catch(err => {
      console.error('Error connecting to the database:', err);
    });
});