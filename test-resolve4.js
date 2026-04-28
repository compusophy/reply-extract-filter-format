import { ethers } from "ethers";

async function test() {
  const rpcs = [
    "https://eth.meowrpc.com",
    "https://rpc.eth.gateway.fm",
    "https://1rpc.io/eth",
    "https://ethereum-rpc.publicnode.com"
  ];
  for (const url of rpcs) {
    console.log("Trying", url);
    try {
      const p = new ethers.JsonRpcProvider(url);
      const a = await p.resolveName("vitalik.eth");
      console.log(url, "->", a);
    } catch (e) {
      console.log(url, "error", e.message);
    }
  }
}
test();
