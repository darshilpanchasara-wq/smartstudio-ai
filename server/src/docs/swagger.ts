import swaggerJsdoc from 'swagger-jsdoc';

export const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'SmartStudio AI API',
      version: '1.0.0',
      description:
        'Multi-tenant AI-powered photography management platform API. Tagline: Every Memory, Automatically Found.',
    },
    servers: [{ url: '/api/v1' }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
    paths: {
      '/health': {
        get: {
          tags: ['System'],
          summary: 'API and AI service healthcheck',
          responses: { '200': { description: 'Healthy' } },
        },
      },
      '/auth/register': {
        post: {
          tags: ['Auth'],
          summary: 'Register a studio owner or client account',
          responses: { '201': { description: 'Registered' } },
        },
      },
      '/auth/login': {
        post: {
          tags: ['Auth'],
          summary: 'Login with email and password',
          responses: { '200': { description: 'Authenticated' } },
        },
      },
      '/auth/session': {
        post: {
          tags: ['Auth'],
          summary: 'Exchange Firebase ID token for SmartStudio session JWT',
          responses: { '200': { description: 'Session created' } },
        },
      },
      '/events': {
        get: {
          tags: ['Events'],
          security: [{ bearerAuth: [] }],
          summary: 'List events for current studio',
          responses: { '200': { description: 'Event list' } },
        },
        post: {
          tags: ['Events'],
          security: [{ bearerAuth: [] }],
          summary: 'Create a new event with unique event code and QR code',
          responses: { '201': { description: 'Event created' } },
        },
      },
      '/events/{eventId}/photos/upload': {
        post: {
          tags: ['Photos'],
          security: [{ bearerAuth: [] }],
          summary: 'Upload event photos and trigger AI face detection pipeline',
          responses: { '201': { description: 'Uploaded and queued' } },
        },
      },
      '/portal/access': {
        post: {
          tags: ['Client Portal'],
          summary: 'Verify event code and optional password',
          responses: { '200': { description: 'Access granted' } },
        },
      },
      '/portal/match': {
        post: {
          tags: ['Client Portal'],
          summary: 'Match one or more selfies against event FAISS face index',
          responses: { '200': { description: 'Matched gallery returned' } },
        },
      },
      '/portal/download': {
        post: {
          tags: ['Client Portal'],
          summary: 'Download selected photos as signed URL or ZIP archive',
          responses: { '200': { description: 'Download stream' } },
        },
      },
      '/billing/plans': {
        get: {
          tags: ['Billing'],
          summary: 'List active subscription plans',
          responses: { '200': { description: 'Plan list' } },
        },
      },
      '/admin/analytics': {
        get: {
          tags: ['Admin'],
          security: [{ bearerAuth: [] }],
          summary: 'Platform-wide SaaS analytics',
          responses: { '200': { description: 'Analytics payload' } },
        },
      },
    },
  },
  apis: [],
});
