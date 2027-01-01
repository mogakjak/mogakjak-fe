import { defineConfig } from '@playwright/test';
export default defineConfig({ testDir:'.',testMatch:'chat.spec.ts',workers:1,fullyParallel:false,retries:0,timeout:45_000,
  outputDir:'../../.chat-e2e/results',reporter:'list',
  use:{baseURL:process.env.CHAT_E2E_BASE_URL,viewport:{width:1280,height:900},headless:true,screenshot:'only-on-failure',trace:'retain-on-failure',
    launchOptions:{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || (process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined)},
  },
});
