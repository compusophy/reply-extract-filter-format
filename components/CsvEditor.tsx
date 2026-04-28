import React, { useState, useRef } from 'react';
import Papa from 'papaparse';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Copy, Download, Upload, Trash2, FileSpreadsheet, ArrowRight } from "lucide-react";

interface CsvEditorProps {
  onSendToResolver?: (ensList: string[]) => void;
}

export function CsvEditor({ onSendToResolver }: CsvEditorProps) {
  const [data, setData] = useState<Record<string, string>[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [dedupeCol, setDedupeCol] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.name.toLowerCase().endsWith('.txt')) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const text = event.target?.result as string;
        if (!text) return;
        const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
        // Treat each line as an address
        const parsedData = lines.map(line => ({ address: line }));
        setData(parsedData);
        setHeaders(["address"]);
        setDedupeCol("address");
      };
      reader.readAsText(file);
    } else {
      Papa.parse<Record<string, string>>(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          setData(results.data);
          if (results.meta.fields) {
            setHeaders(results.meta.fields);
            // Try to auto-select a good column for deduplication
            const ensField = results.meta.fields.find(f => f.toLowerCase().includes('ens') || f.toLowerCase().includes('address'));
            if (ensField) setDedupeCol(ensField);
            else setDedupeCol(results.meta.fields[0] || "");
          }
        }
      });
    }

    // Reset input so the same file could be selected again
    e.target.value = "";
  };

  const removeDuplicates = () => {
    if (!dedupeCol || data.length === 0) return;

    const seen = new Set<string>();
    const newData = data.filter((row) => {
      const val = row[dedupeCol];
      if (!val) return true; // Keep rows without the col value? Or drop them? Keep to be safe.
      
      const lowerVal = val.toLowerCase().trim();
      if (seen.has(lowerVal)) {
        return false;
      }
      seen.add(lowerVal);
      return true;
    });

    setData(newData);
  };

  const downloadCsv = () => {
    if (data.length === 0) return;

    const csvContent = Papa.unparse(data);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", "cleaned_data.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const downloadEnsOnly = () => {
    if (data.length === 0 || !dedupeCol) return;
    
    // We export a single column 'ENS'
    const ensData = data.map(row => ({ ENS: row[dedupeCol] })).filter(row => row.ENS);
    const csvContent = Papa.unparse(ensData);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", "ens_only.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const downloadAirdropTemplate = () => {
    if (data.length === 0 || !dedupeCol) return;
    
    // We export an address and editions column
    const airdropData = data.map(row => ({ 
      address: row[dedupeCol], 
      editions: 1 
    })).filter(row => row.address);
    
    const csvContent = Papa.unparse(airdropData);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", "airdrop_template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSendToResolver = () => {
    if (!onSendToResolver || !dedupeCol) return;
    const ensList = data.map(row => row[dedupeCol]).filter(Boolean);
    onSendToResolver(ensList);
  };

  return (
    <div className="space-y-6">
      <Card className="bg-[#14161B] border-white/5 rounded-xl text-slate-200">
        <CardHeader>
          <CardTitle className="text-xl font-serif italic text-white flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5" />
            CSV Duplicate Remover & Exporter
          </CardTitle>
          <CardDescription className="text-xs uppercase tracking-wider text-slate-400 font-semibold mt-1">
            Upload any CSV, select a column to remove duplicates, and export the pure ENS list.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col md:flex-row gap-4 items-end">
            <div className="space-y-2 flex-grow">
              <input
                type="file"
                accept=".csv,.txt"
                ref={fileInputRef}
                className="hidden"
                onChange={handleFileUpload}
              />
              <Button
                variant="outline"
                className="w-full bg-black/40 border-white/10 hover:bg-white/5 text-slate-200 justify-start"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="w-4 h-4 mr-2" />
                Upload File (.csv, .txt)
              </Button>
            </div>

            {headers.length > 0 && (
              <div className="space-y-2 flex-grow">
                <label className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
                  Deduplicate / Extract Column
                </label>
                <select
                  className="w-full bg-black/40 border border-white/10 rounded px-3 py-2 text-sm font-mono focus:border-indigo-500 outline-none transition-colors text-slate-200"
                  value={dedupeCol}
                  onChange={(e) => setDedupeCol(e.target.value)}
                >
                  {headers.map((h, i) => (
                    <option key={i} value={h} className="bg-[#14161B]">
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            )}
            
            <Button
                className="bg-indigo-600 hover:bg-indigo-700 text-white border-0"
                onClick={removeDuplicates}
                disabled={data.length === 0 || !dedupeCol}
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Remove Duplicates
            </Button>
          </div>
        </CardContent>
      </Card>

      {data.length > 0 && (
        <Card className="flex flex-col bg-[#14161B] border-white/5 rounded-xl text-slate-200 overflow-hidden">
          <CardHeader className="flex flex-col md:flex-row md:items-center justify-between space-y-4 md:space-y-0 p-6 border-b border-white/5">
            <div>
              <CardTitle className="text-xl font-serif italic text-white flex items-center gap-2">
                Preview Data
              </CardTitle>
              <CardDescription className="text-xs uppercase tracking-wider text-slate-400 font-semibold mt-1">
                Showing {data.length} rows loaded
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button 
                onClick={downloadCsv} 
                className="flex items-center gap-2 px-3 py-2 border border-white/10 rounded-full bg-transparent hover:bg-white/5 text-xs text-white uppercase tracking-tighter transition-colors"
                disabled={data.length === 0}
              >
                <Download className="w-3 h-3 mr-2" />
                Clean CSV
              </Button>
              <Button 
                onClick={downloadEnsOnly} 
                className="flex items-center gap-2 px-3 py-2 border border-indigo-500/30 rounded-full bg-indigo-500/10 hover:bg-indigo-500/20 text-xs text-indigo-200 uppercase tracking-tighter transition-colors"
                disabled={data.length === 0}
              >
                <Download className="w-3 h-3 mr-2" />
                ENS Only CSV
              </Button>
              <Button 
                onClick={downloadAirdropTemplate} 
                className="flex items-center gap-2 px-3 py-2 border border-orange-500/30 rounded-full bg-orange-500/10 hover:bg-orange-500/20 text-xs text-orange-200 uppercase tracking-tighter transition-colors"
                disabled={data.length === 0}
              >
                <FileSpreadsheet className="w-3 h-3 mr-2" />
                Airdrop Template
              </Button>
              {onSendToResolver && (
                <Button 
                  onClick={handleSendToResolver} 
                  className="flex items-center gap-2 px-3 py-2 border-0 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-xs text-emerald-300 uppercase tracking-tighter transition-colors"
                  disabled={data.length === 0}
                >
                  <ArrowRight className="w-3 h-3 mr-2" />
                  Send to Resolver
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-0">
             <ScrollArea className="h-[400px] w-full">
                <Table>
                  <TableHeader className="sticky top-0 bg-black/20 text-[10px] uppercase text-slate-500 font-bold tracking-widest z-10 border-b border-white/5">
                    <TableRow className="border-none hover:bg-transparent">
                      {headers.map(h => (
                        <TableHead key={h} className="px-6 py-4 text-slate-500">
                          {h}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-sm font-mono text-slate-300">
                    {data.slice(0, 100).map((row, i) => ( // only show 100 for performance
                      <TableRow key={i} className="hover:bg-white/5 transition-colors group border-b border-white/5">
                        {headers.map(h => (
                          <TableCell key={h} className="px-6 py-4 whitespace-nowrap overflow-hidden text-ellipsis max-w-xs opacity-70">
                            {row[h]}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {data.length > 100 && (
                  <div className="p-4 text-center text-xs text-slate-500 font-mono">
                    Showing first 100 rows. Download to see all data.
                  </div>
                )}
             </ScrollArea>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
