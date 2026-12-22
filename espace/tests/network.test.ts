import { test } from "node:test";
import assert from "node:assert/strict";
import { networkOf } from "../lib/network.ts";

test("réseau : adresse entière en IPv4, 64 premiers bits en IPv6", () => {
  assert.equal(networkOf("203.0.113.9"), "203.0.113.9");
  assert.equal(networkOf("::ffff:203.0.113.9"), "203.0.113.9");
  assert.equal(networkOf("2001:DB8:1:2:aaaa::1"), "2001:db8:1:2::/64");
  assert.equal(networkOf("2001:db8:1:2:bbbb:cccc:dddd:eeee"), networkOf("2001:0db8:0001:0002::7"));
  assert.notEqual(networkOf("2001:db8:1:3::1"), networkOf("2001:db8:1:2::1"));
});
