import { ProviderLogin } from './providerLogin'
import { gateway } from './gateway'
export const providerLogin = new ProviderLogin((method, params, options) => gateway.request(method, params, options), localStorage)
export const connectorLogin = new ProviderLogin((method, params, options) => gateway.request(method, params, options), localStorage, true)
