'use strict';
// Fail closed on accidental connections during the synthetic node test suite.
// Test fixtures can replace fetch with their explicit mock.
const deny = () => { throw new Error('ATLAS_LAB_NETWORK_DENIED'); };
require('node:net').Socket.prototype.connect = deny;
require('node:dgram').Socket.prototype.send = deny;
require('node:dgram').Socket.prototype.connect = deny;
globalThis.fetch = async () => deny();
