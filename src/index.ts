#!/usr/bin/env node
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { createDataSource } from './data-source.ts'
import { createServer } from './server.ts'

const dataSource = createDataSource()
serveStdio(() => createServer(dataSource))
console.error('a11ysupport-mcp is running on stdio')
