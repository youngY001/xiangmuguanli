import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'robots.txt'],
      manifest: {
        name: '项目管理器',
        short_name: 'PM',
        description: '现代化项目管理工具，为高效协作而生',
        theme_color: '#0891b2',
        background_color: '#0c0a09',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'gstatic-fonts-cache',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /\/api\//i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api-cache',
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 5 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: [
      {
        find: '@',
        replacement: path.resolve(__dirname, './src'),
      },
      {
        // 将 echarts 全量导入重定向到按需导入配置文件
        // 仅匹配精确的 'echarts'，不影响 'echarts/core'、'echarts/charts' 等子路径
        find: /^echarts$/,
        replacement: path.resolve(__dirname, './src/utils/echarts-import.ts'),
      },
    ],
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/socket.io': {
        target: 'http://localhost:3001',
        ws: true,
      },
    },
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react-router-dom',
      'react/jsx-runtime',
      'antd',
      '@ant-design/icons',
      'dayjs',
      'dayjs/plugin/relativeTime',
      'dayjs/plugin/isBetween',
      'dayjs/plugin/isSameOrBefore',
      'dayjs/plugin/isSameOrAfter',
      'axios',
      'zustand',
      'sonner',
      'jwt-decode',
      'socket.io-client',
      '@tanstack/react-query',
      'framer-motion',
      '@dnd-kit/core',
      '@dnd-kit/sortable',
      '@dnd-kit/utilities',
      'file-saver',
      '@formkit/auto-animate',
      'markmap-plus',
    ],
  },
  // CSS 配置
  css: {
    // 生产环境 CSS 代码分割（每个 chunk 独立 CSS 文件）
    devSourcemap: true,
  },
  build: {
    // 生产环境关闭 sourcemap（减小体积，避免源码泄露）
    sourcemap: false,
    // 目标浏览器支持 ES2020+
    target: 'es2020',
    // CSS 代码分割
    cssCodeSplit: true,
    // chunk 大小警告阈值 500KB
    chunkSizeWarningLimit: 500,
    // 最小化 chunk 大小（避免过多小文件请求）
    minify: 'esbuild',
    // 优化 rollup 输出
    rollupOptions: {
      output: {
        // 将大依赖拆分为独立 vendor chunk，减小首屏 bundle
        manualChunks(id: string) {
          if (id.includes('node_modules/antd') || id.includes('node_modules/@ant-design')) return 'vendor-antd';
          if (id.includes('node_modules/echarts') || id.includes('echarts-for-react') || id.includes('node_modules/zrender') || id.includes('echarts-import')) return 'vendor-echarts';
          if (id.includes('node_modules/@tiptap')) return 'vendor-tiptap';
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom') || id.includes('node_modules/react-router')) return 'vendor-react';
          if (id.includes('node_modules/@tanstack')) return 'vendor-query';
          if (id.includes('node_modules/@react-pdf') || id.includes('node_modules/jspdf')) return 'vendor-pdf';
          if (id.includes('node_modules/framer-motion')) return 'vendor-framer';
          if (id.includes('node_modules/@dnd-kit')) return 'vendor-dnd';
          if (id.includes('node_modules/d3')) return 'vendor-d3';
          if (id.includes('node_modules/xlsx') || id.includes('node_modules/exceljs')) return 'vendor-excel';
          if (id.includes('node_modules/@xyflow')) return 'vendor-flow';
          if (id.includes('node_modules/socket.io-client')) return 'vendor-socket';
        },
        // 优化 chunk 文件名
        chunkFileNames: 'assets/js/[name]-[hash].js',
        entryFileNames: 'assets/js/[name]-[hash].js',
        assetFileNames: 'assets/[ext]/[name]-[hash].[ext]',
      },
    },
  },
})