import { APIGatewayProxyEvent, APIGatewayProxyResult, Context } from 'aws-lambda';
import { getAthenaService } from '../services';
import { config } from '../config';
import {
  errorResponse,
  parseLimit,
  escapeSqlString,
  sanitizeIdentifier,
  ValidationError,
} from '../utils';

// Interface for the full telemetry response format
interface TelemetryDevice {
  _id: string;
  anonymizedDeviceId: string;
  orgId: string;
  payload: {
    programRuntimeInfo: {
      dataCaptureDateTimeUtc: string;
      programVersionUsed: string;
    };
    computerInfo: {
      manufacturer: string;
      model: string;
      systemSkuNumber: string;
      totalInstalledPhysicalMemory: number;
    };
    biosInfo: {
      version: string;
      releaseDateString: string;
    };
    osInfo: {
      name: string;
      version: string;
    };
    cpuInfo: {
      name: string;
    };
    uefiVariablesInfo?: {
      variables: Array<{
        name: string;
        vendorGuid: string;
        valueLength: number;
        rawValueBase64: string;
        attributes: number;
      }>;
    };
    storageInfo?: {
      physicalDisksInSystem: Array<{
        model: string;
        size: number;
        partitions: Array<{
          partitionNumber: number;
          size: number;
          gptTypeString: string;
          logicalVolume?: {
            fileSystem: string;
            bitLockerInfo?: {
              bitLockerProtectionStatusText: string;
            };
          };
        }>;
      }>;
    };
    tpmInfo?: {
      manufacturerVersionFull20: string;
      tpmManufacturer: string;
      tpmPcrBanks?: {
        shA1Banks: Array<{ number: number; value: string }>;
        shA256Banks: Array<{ number: number; value: string }>;
      };
    };
  };
}

interface TelemetryFullResponse {
  data: {
    devices: TelemetryDevice[];
  };
}

// Raw data from silver_notebook_specs table (main specs data)
interface RawSpecsData {
  device_id: string;
  event_timestamp: string;
  manufacturer: string;
  model: string;
  cpu_model: string;
  os_name: string;
  os_version: string;
  bios_version: string;
  secure_boot_status: string;
  hardware_hash: string;
  [key: string]: unknown;
}

// Raw data from silver_notebook_metrics table (additional metrics)
interface RawMetricsData {
  device_id: string;
  event_timestamp: string;
  ram_bytes_total: number;
  [key: string]: unknown;
}

// Raw data from silver_notebook_disks table
interface RawDiskData {
  device_id: string;
  event_timestamp: string;
  model: string;
  size: number;
  partitions: string; // JSON string from Athena
  [key: string]: unknown;
}

// Raw data from silver_notebook_uefi table
interface RawUefiData {
  device_id: string;
  event_timestamp: string;
  name: string;
  vendorguid: string;
  valuelength: number;
  rawvaluebase64: string;
  attributes: number;
  [key: string]: unknown;
}

// Parsed partition structure
interface ParsedPartition {
  partitionNumber: number;
  size: number;
  gptTypeString: string;
  logicalVolume?: {
    fileSystem: string;
    bitLockerInfo?: {
      bitLockerProtectionStatusText: string;
    };
  };
}

/**
 * Parse the partitions string from Athena into proper objects
 * Format: [{partitionNumber=1, size={int=272629760, long=null}, gptTypeString=EFI System Partition, ...}]
 */
function parsePartitions(partitionsStr: string): ParsedPartition[] {
  if (!partitionsStr || partitionsStr === '[]') {
    return [];
  }
  
  try {
    // The format from Athena is like: [{key=value, ...}]
    // We need to convert it to proper JSON
    const partitions: ParsedPartition[] = [];
    
    // Remove outer brackets
    const content = partitionsStr.slice(1, -1);
    
    // Split by }, { to get individual partitions
    const partitionStrings = content.split(/\},\s*\{/);
    
    for (const partStr of partitionStrings) {
      // Clean up braces
      const cleaned = partStr.replace(/^\{|\}$/g, '');
      
      // Extract values using regex
      const partitionNumberMatch = cleaned.match(/partitionNumber=(\d+)/);
      // Match size with int or long value (handles both int=X and long=X, including null values)
      const sizeIntMatch = cleaned.match(/size=\{int=(\d+)/);
      const sizeLongMatch = cleaned.match(/size=\{[^}]*long=(\d+)/);
      const gptTypeMatch = cleaned.match(/gptTypeString=([^,}]+)/);
      const fileSystemMatch = cleaned.match(/fileSystem=([^,}]+)/);
      const bitLockerMatch = cleaned.match(/bitLockerProtectionStatusText=([^}]+)/);
      
      const partitionNumber = partitionNumberMatch ? parseInt(partitionNumberMatch[1]) : 0;
      // Use long value if int is null, otherwise use int
      const size = sizeLongMatch ? parseInt(sizeLongMatch[1]) : 
                   (sizeIntMatch ? parseInt(sizeIntMatch[1]) : 0);
      const gptTypeString = gptTypeMatch ? gptTypeMatch[1].trim() : 'Unknown';
      const fileSystem = fileSystemMatch ? fileSystemMatch[1].trim() : undefined;
      const bitLockerStatus = bitLockerMatch ? bitLockerMatch[1].trim().replace(/\}$/, '') : undefined;
      
      const partition: ParsedPartition = {
        partitionNumber,
        size,
        gptTypeString,
      };
      
      if (fileSystem) {
        partition.logicalVolume = {
          fileSystem,
        };
        if (bitLockerStatus) {
          partition.logicalVolume.bitLockerInfo = {
            bitLockerProtectionStatusText: bitLockerStatus,
          };
        }
      }
      
      partitions.push(partition);
    }
    
    return partitions;
  } catch (error) {
    console.warn('Error parsing partitions:', error, 'Input:', partitionsStr);
    return [];
  }
}

/**
 * GET /telemetry/full
 * 
 * Returns full device telemetry data in the complete nested JSON format.
 * Includes hardware, BIOS, OS, TPM, storage, and UEFI information.
 * 
 * Query Parameters:
 *   - deviceId: Filter by specific device ID
 *   - limit: Maximum number of devices to return (default: 100, max: 1000)
 *   - nextToken: Pagination token for subsequent requests
 */
export async function handler(
  event: APIGatewayProxyEvent,
  _context: Context
): Promise<APIGatewayProxyResult> {
  console.log('GET /telemetry/full', JSON.stringify({
    queryStringParameters: event.queryStringParameters,
    requestId: _context.awsRequestId,
  }));

  try {
    const params = event.queryStringParameters || {};
    
    // Parse and validate parameters
    const limit = parseLimit(
      params.limit,
      config.query.defaultLimit,
      config.query.maxLimit
    );

    // Build query - using silver_notebook_specs for bios, os, cpu data
    let specsQuery = `SELECT * FROM silver_notebook_specs`;
    
    // Add optional device filter
    if (params.deviceId) {
      const sanitizedDeviceId = sanitizeIdentifier(params.deviceId);
      if (sanitizedDeviceId !== params.deviceId) {
        throw new ValidationError('Invalid deviceId format');
      }
      specsQuery += ` WHERE device_id = '${escapeSqlString(params.deviceId)}'`;
    }
    
    specsQuery += ` ORDER BY event_timestamp DESC LIMIT ${limit}`;

    console.log('Executing specs query:', specsQuery);

    // Execute query for specs (main device data)
    const athenaService = getAthenaService();
    const specsResult = await athenaService.executeQuery<RawSpecsData>({
      query: specsQuery,
      maxResults: limit,
      nextToken: params.nextToken,
    });

    // Get device IDs to fetch additional data
    const deviceIds = specsResult.data.map(row => row.device_id);
    
    if (deviceIds.length === 0) {
      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
        body: JSON.stringify({ data: { devices: [] } }),
      };
    }
    
    const deviceIdList = deviceIds.map(id => `'${escapeSqlString(id)}'`).join(',');
    
    // Build metrics query for additional data (only RAM available in this table)
    const metricsQuery = `SELECT device_id, ram_bytes_total FROM ${config.tables.silver.notebookMetrics} WHERE device_id IN (${deviceIdList})`;
    
    console.log('Executing metrics query:', metricsQuery);
    
    // Build disk query for storage info
    const diskQuery = `SELECT device_id, model, size, partitions FROM silver_notebook_disks WHERE device_id IN (${deviceIdList})`;
    
    console.log('Executing disk query:', diskQuery);
    
    // Build UEFI query for UEFI variables
    const uefiQuery = `SELECT device_id, name, vendorguid, valuelength, rawvaluebase64, attributes FROM silver_notebook_uefi WHERE device_id IN (${deviceIdList})`;
    
    console.log('Executing uefi query:', uefiQuery);
    
    // Execute all queries in parallel
    const [metricsResult, diskResult, uefiResult] = await Promise.all([
      athenaService.executeQuery<RawMetricsData>({
        query: metricsQuery,
        maxResults: limit,
      }),
      athenaService.executeQuery<RawDiskData>({
        query: diskQuery,
        maxResults: limit * 10, // Devices can have multiple disks
      }),
      athenaService.executeQuery<RawUefiData>({
        query: uefiQuery,
        maxResults: limit * 50, // Devices can have many UEFI variables
      }),
    ]);
    
    // Index metrics by device_id
    const metricsByDevice = new Map<string, RawMetricsData>();
    for (const metric of metricsResult.data) {
      metricsByDevice.set(metric.device_id, metric);
    }
    
    // Group disks by device_id
    const disksByDevice = new Map<string, RawDiskData[]>();
    for (const disk of diskResult.data) {
      const existing = disksByDevice.get(disk.device_id) || [];
      existing.push(disk);
      disksByDevice.set(disk.device_id, existing);
    }
    
    // Group UEFI variables by device_id
    const uefiByDevice = new Map<string, RawUefiData[]>();
    for (const uefi of uefiResult.data) {
      const existing = uefiByDevice.get(uefi.device_id) || [];
      existing.push(uefi);
      uefiByDevice.set(uefi.device_id, existing);
    }

    // Transform data to full telemetry format combining all sources
    const devices: TelemetryDevice[] = specsResult.data.map((specs) => 
      transformToTelemetryFormat(
        specs, 
        metricsByDevice.get(specs.device_id),
        disksByDevice.get(specs.device_id) || [],
        uefiByDevice.get(specs.device_id) || []
      )
    );

    // Build response in the exact format requested
    const response: TelemetryFullResponse = {
      data: {
        devices,
      },
    };

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      },
      body: JSON.stringify(response, null, 2),
    };

  } catch (error) {
    console.error('Handler error:', error);
    return errorResponse(error instanceof Error ? error : new Error(String(error)));
  }
}

/**
 * Transform raw Athena data to the full telemetry format
 * Combines data from silver_notebook_specs, silver_notebook_metrics, silver_notebook_disks, and silver_notebook_uefi
 */
function transformToTelemetryFormat(
  specs: RawSpecsData, 
  metrics: RawMetricsData | undefined,
  disks: RawDiskData[],
  uefiVariables: RawUefiData[]
): TelemetryDevice {
  // Generate a short ID from device_id
  const shortId = specs.device_id.substring(0, 20).toLowerCase();

  // Build storage info from disk data
  const storageInfo = disks.length > 0 ? {
    physicalDisksInSystem: disks.map(disk => ({
      model: disk.model || 'Unknown',
      size: typeof disk.size === 'number' ? disk.size : parseInt(String(disk.size)) || 0,
      partitions: parsePartitions(disk.partitions),
    })),
  } : undefined;
  
  // Build UEFI variables info from uefi data
  const uefiVariablesInfo = uefiVariables.length > 0 ? {
    variables: uefiVariables.map(uefi => ({
      name: uefi.name,
      vendorGuid: uefi.vendorguid,
      valueLength: typeof uefi.valuelength === 'number' ? uefi.valuelength : parseInt(String(uefi.valuelength)) || 0,
      rawValueBase64: uefi.rawvaluebase64,
      attributes: typeof uefi.attributes === 'number' ? uefi.attributes : parseInt(String(uefi.attributes)) || 0,
    })),
  } : {
    // Fallback to secure_boot_status from specs if no UEFI data
    variables: [
      {
        name: 'SecureBoot',
        vendorGuid: '8be4df61-93ca-11d2-aa0d-00e098032b8c',
        valueLength: 1,
        rawValueBase64: specs.secure_boot_status || 'AA==',
        attributes: 7,
      },
    ],
  };

  return {
    _id: shortId,
    anonymizedDeviceId: specs.device_id,
    orgId: 'HP Assess and Respond',
    payload: {
      programRuntimeInfo: {
        dataCaptureDateTimeUtc: specs.event_timestamp,
        programVersionUsed: '1.0.11.1', // Default version
      },
      computerInfo: {
        manufacturer: specs.manufacturer || 'HP',
        model: specs.model || 'Unknown',
        systemSkuNumber: 'Unknown', // Not available in current tables
        totalInstalledPhysicalMemory: metrics?.ram_bytes_total || 0,
      },
      biosInfo: {
        version: specs.bios_version || 'Unknown',
        releaseDateString: 'Unknown', // Not available in silver_notebook_specs
      },
      osInfo: {
        name: specs.os_name || 'Unknown',
        version: specs.os_version || 'Unknown',
      },
      cpuInfo: {
        name: specs.cpu_model || 'Unknown',
      },
      uefiVariablesInfo,
      storageInfo,
      // tpmInfo not available in current tables
    },
  };
}
