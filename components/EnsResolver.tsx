import React, { useState, useEffect } from 'react';
import { ethers } from 'ethers';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Download, Loader2, Play, Search, AlertCircle, Wallet } from "lucide-react";
import Papa from 'papaparse';

interface EnsResolverProps {
  initialEnsList?: string[];
}

interface ResolvedEntry {
  ens: string;
  address: string | null;
  status: 'pending' | 'resolving' | 'resolved' | 'error' | 'not-found';
  error?: string;
}

export function EnsResolver({ initialEnsList = [] }: EnsResolverProps) {
  const [inputText, setInputText] = useState("");
  const [entries, setEntries] = useState<ResolvedEntry[]>([]);
  const [isResolving, setIsResolving] = useState(false);
  const [rpcUrl, setRpcUrl] = useState("https://ethereum-rpc.publicnode.com"); 
  const [useWalletConnector, setUseWalletConnector] = useState(false);

  // Initialize from props if provided
  useEffect(() => {
    if (initialEnsList.length > 0) {
      setInputText(initialEnsList.join('\n'));
      handleParse(initialEnsList.join('\n'));
    }
    
    // Auto-detect wallet
    if (typeof window !== 'undefined' && (window as any).ethereum) {
      setUseWalletConnector(true);
    }
  }, [initialEnsList]);

  const handleParse = (text: string) => {
    const list = text.split('\n')
      .map(s => s.trim())
      .filter(s => s.toLowerCase().endsWith('.eth'));
      
    // deduplicate
    const unique = Array.from(new Set(list));
    
    setEntries(unique.map(ens => ({
      ens,
      address: null,
      status: 'pending'
    })));
  };

  const withTimeout = (promise: Promise<any>, ms: number) => {
    let timeoutId: NodeJS.Timeout;
    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error("RPC Timeout"));
      }, ms);
    });
    return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timeoutId));
  };

  const handleResolve = async (withWallet: boolean) => {
    if (entries.length === 0) return;
    setIsResolving(true);
    
    let provider: ethers.Provider;
    try {
      if (withWallet && (window as any).ethereum) {
        provider = new ethers.BrowserProvider((window as any).ethereum);
        await (provider as ethers.BrowserProvider).send("eth_requestAccounts", []);
      } else if (rpcUrl) {
        provider = new ethers.JsonRpcProvider(rpcUrl);
      } else {
        provider = ethers.getDefaultProvider('mainnet');
      }
    } catch (err: any) {
      console.error(err);
      alert("Could not connect: " + err.message);
      setIsResolving(false);
      return;
    }

    // Reset pending/error items back to pending
    const resetEntries = entries.map(e => e.status === 'resolved' || e.status === 'not-found' ? e : { ...e, status: 'pending' as const });
    setEntries(resetEntries);
    
    const batchSize = 5;
    
    for (let i = 0; i < resetEntries.length; i += batchSize) {
      const batch = resetEntries.slice(i, i + batchSize).filter(e => e.status === 'pending');
      if (batch.length === 0) continue;
      
      const promises = batch.map(async (entry) => {
        const idx = resetEntries.findIndex(e => e.ens === entry.ens);
        if (idx === -1) return;
        
        setEntries(prev => {
          const next = [...prev];
          next[idx] = { ...next[idx], status: 'resolving' };
          return next;
        });

        try {
          const address = await withTimeout(provider.resolveName(entry.ens), 15000);
          if (address) {
            setEntries(prev => {
              const next = [...prev];
              next[idx] = { ...next[idx], address, status: 'resolved' };
              return next;
            });
          } else {
            setEntries(prev => {
              const next = [...prev];
              next[idx] = { ...next[idx], status: 'not-found' };
              return next;
            });
          }
        } catch (error: any) {
          setEntries(prev => {
            const next = [...prev];
            next[idx] = { ...next[idx], status: 'error', error: error.message || "Failed" };
            return next;
          });
        }
      });
      
      await Promise.allSettled(promises);
      
      // Delay slightly between batches for public RPCs
      if (!withWallet) {
        await new Promise(res => setTimeout(res, 500));
      }
    }

    setIsResolving(false);
  };

  const downloadResolved = () => {
    const data = entries.map(e => ({
      ENS: e.ens,
      ETH_Address: e.address || "",
      Status: e.status
    }));
    
    const csvContent = Papa.unparse(data);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", "resolved_ens.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const downloadAddressesOnly = () => {
    const data = entries
      .filter(e => e.address)
      .map(e => e.address);
      
    if (data.length === 0) return;

    const content = data.join('\n');
    const blob = new Blob([content], { type: "text/plain;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", "eth_addresses_only.txt");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const resolvedCount = entries.filter(e => e.status === 'resolved').length;
  const pendingCount = entries.filter(e => e.status === 'pending' || e.status === 'resolving').length;
  const errorCount = entries.filter(e => e.status === 'not-found' || e.status === 'error').length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-1 space-y-6">
          <Card className="bg-[#14161B] border-white/5 rounded-xl text-slate-200">
            <CardHeader>
              <CardTitle className="text-xl font-serif italic text-white flex items-center gap-2">
                <Search className="w-5 h-5" />
                Input ENS List
              </CardTitle>
              <CardDescription className="text-xs uppercase tracking-wider text-slate-400 font-semibold mt-1">
                Paste ENS names below, one per line.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block flex justify-between">
                  <span>ENS Names (.eth)</span>
                  <span className="text-indigo-400">{entries.length} valid entries</span>
                </label>
                <textarea
                  className="w-full h-[200px] bg-black/40 border border-white/10 rounded px-3 py-2 text-sm font-mono focus:border-indigo-500 outline-none transition-colors text-slate-200 resize-none"
                  placeholder="vitalik.eth&#10;dwr.eth"
                  value={inputText}
                  onChange={(e) => {
                    setInputText(e.target.value);
                    handleParse(e.target.value);
                  }}
                />
              </div>

              <div className="space-y-2 pt-2 border-t border-white/10">
                <label className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
                  Public RPC URL Fallback
                </label>
                <Input
                  className="w-full bg-black/40 border border-white/10 rounded px-3 py-2 text-sm font-mono focus:border-indigo-500 outline-none transition-colors text-slate-200"
                  value={rpcUrl}
                  onChange={(e) => setRpcUrl(e.target.value)}
                  placeholder="https://ethereum-rpc.publicnode.com"
                />
              </div>

              <div className="space-y-3 mt-4">
                {useWalletConnector && (
                  <Button
                    className="w-full bg-orange-600 hover:bg-orange-700 text-white border-0 py-3 text-xs font-bold uppercase tracking-widest"
                    onClick={() => handleResolve(true)}
                    disabled={isResolving || entries.length === 0}
                  >
                    {isResolving ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Wallet className="w-4 h-4 mr-2" />
                    )}
                    Resolve via Wallet (Fastest)
                  </Button>
                )}
                <Button
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white border-0 py-3 text-xs font-bold uppercase tracking-widest opacity-80"
                  onClick={() => handleResolve(false)}
                  disabled={isResolving || entries.length === 0}
                >
                  {isResolving ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4 mr-2" />
                  )}
                  Resolve via Public RPC
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-[#14161B] border-white/5 rounded-xl text-slate-200">
            <CardHeader className="py-4">
              <CardTitle className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Stats</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Total Entries</span>
                  <span className="text-white font-mono">{entries.length}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Resolved</span>
                  <span className="text-emerald-400 font-mono">{resolvedCount}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Not Found / Error</span>
                  <span className="text-red-400 font-mono">{errorCount}</span>
                </div>
                <div className="w-full bg-white/5 h-1 mt-4 rounded-full overflow-hidden flex">
                  {entries.length > 0 && (
                    <>
                      <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${(resolvedCount / entries.length) * 100}%` }}></div>
                      <div className="h-full bg-red-500 transition-all duration-300" style={{ width: `${(errorCount / entries.length) * 100}%` }}></div>
                      <div className="h-full bg-indigo-500 transition-all duration-300" style={{ width: `${(isResolving ? ((entries.length - pendingCount - resolvedCount - errorCount) / entries.length) * 100 : 0)}%` }}></div>
                    </>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="md:col-span-2 h-full">
          <Card className="h-full flex flex-col bg-[#14161B] border-white/5 rounded-xl text-slate-200 overflow-hidden">
            <CardHeader className="flex flex-col md:flex-row md:items-center justify-between space-y-4 md:space-y-0 p-6 border-b border-white/5">
              <div>
                <CardTitle className="text-xl font-serif italic text-white flex items-center gap-2">
                  Resolution Results
                </CardTitle>
                <CardDescription className="text-xs uppercase tracking-wider text-slate-400 font-semibold mt-1">
                  Live progress of address lookup
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button 
                  onClick={downloadAddressesOnly} 
                  className="flex items-center gap-2 px-3 py-2 border border-emerald-500/30 rounded-full bg-emerald-500/10 hover:bg-emerald-500/20 text-xs text-emerald-300 uppercase tracking-tighter transition-colors"
                  disabled={resolvedCount === 0}
                >
                  <Download className="w-3 h-3 mr-2" />
                  ETH Addresses.txt
                </Button>
                <Button 
                  onClick={downloadResolved} 
                  className="flex items-center gap-2 px-3 py-2 border border-white/10 rounded-full bg-transparent hover:bg-white/5 text-xs text-white uppercase tracking-tighter transition-colors"
                  disabled={entries.length === 0}
                >
                  <Download className="w-3 h-3 mr-2" />
                  Full CSV
                </Button>
              </div>
            </CardHeader>
            <CardContent className="flex-1 p-0">
               <ScrollArea className="h-[600px] w-full">
                  <Table>
                    <TableHeader className="sticky top-0 bg-black/20 text-[10px] uppercase text-slate-500 font-bold tracking-widest z-10 border-b border-white/5">
                      <TableRow className="border-none hover:bg-transparent">
                        <TableHead className="px-6 py-4 text-slate-500 w-[200px]">ENS Name</TableHead>
                        <TableHead className="px-6 py-4 text-slate-500">Status</TableHead>
                        <TableHead className="px-6 py-4 text-slate-500 max-w-xs">ETH Address</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="text-sm font-mono text-slate-300">
                      {entries.map((row, i) => (
                        <TableRow key={i} className="hover:bg-white/5 transition-colors group border-b border-white/5">
                          <TableCell className="px-6 py-4 font-semibold text-slate-200">
                            {row.ens}
                          </TableCell>
                          <TableCell className="px-6 py-4">
                            {row.status === 'pending' && <Badge variant="outline" className="bg-transparent border-slate-600 text-slate-400 font-mono text-[10px]">Pending</Badge>}
                            {row.status === 'resolving' && <Badge variant="outline" className="bg-indigo-500/10 border-indigo-500/30 text-indigo-400 font-mono text-[10px]"><Loader2 className="w-3 h-3 mr-1 animate-spin inline" /> Resolving...</Badge>}
                            {row.status === 'resolved' && <Badge variant="outline" className="bg-emerald-500/10 border-emerald-500/30 text-emerald-400 font-mono text-[10px]">Resolved</Badge>}
                            {row.status === 'not-found' && <Badge variant="outline" className="bg-slate-800 border-slate-600 text-slate-400 font-mono text-[10px]">Not Found</Badge>}
                            {row.status === 'error' && (
                              <div className="flex items-center text-red-400 text-[10px]" title={row.error}>
                                <AlertCircle className="w-3 h-3 mr-1" />
                                {row.error && row.error.length > 20 ? row.error.substring(0, 20) + '...' : row.error}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="px-6 py-4 text-xs font-mono text-emerald-200/70" title={row.address || ""}>
                            {row.address ? row.address : '-'}
                          </TableCell>
                        </TableRow>
                      ))}
                      {entries.length === 0 && (
                        <TableRow className="border-none hover:bg-transparent">
                          <TableCell colSpan={3} className="h-32 text-center text-slate-500 font-mono text-sm">
                            No ENS names loaded. Paste names to begin.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
               </ScrollArea>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

