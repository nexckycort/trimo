import { afterAll, beforeAll } from 'bun:test'
import { startApp, stopApp } from './app'

beforeAll(startApp, 120_000)
afterAll(stopApp)
