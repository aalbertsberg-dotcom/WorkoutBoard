# Check the exact uploaded build without modifying group assignments or export-compliance answers.
require 'openssl'
require 'base64'
require 'json'
require 'net/http'
require 'uri'
def b64(value)
  Base64.urlsafe_encode64(value, padding: false)
end
def token
  now = Time.now.to_i
  key = OpenSSL::PKey.read(ENV.fetch('APPSTORE_API_PRIVATE_KEY'))
  unsigned = [b64(JSON.generate({alg:'ES256',kid:ENV.fetch('APPSTORE_API_KEY_ID'),typ:'JWT'})),b64(JSON.generate({iss:ENV.fetch('APPSTORE_ISSUER_ID'),iat:now,exp:now+600,aud:'appstoreconnect-v1'}))].join('.')
  signature = OpenSSL::ASN1.decode(key.sign('SHA256',unsigned)).value.map{|n| n.value.to_s(2).rjust(32,"\0")}.join
  unsigned+'.'+b64(signature)
end
def get(path,params={})
  uri=URI('https://api.appstoreconnect.apple.com/v1/'+path)
  uri.query=URI.encode_www_form(params) unless params.empty?
  request=Net::HTTP::Get.new(uri)
  request['Authorization']='Bearer '+token
  response=Net::HTTP.start(uri.host,uri.port,use_ssl:true,open_timeout:15,read_timeout:30){|http|http.request(request)}
  raise "App Store Connect read failed (HTTP #{response.code})" unless response.is_a?(Net::HTTPSuccess)
  JSON.parse(response.body)
end
version=JSON.parse(File.read('package.json')).fetch('version')
build_number=ENV.fetch('GITHUB_RUN_NUMBER')
app=get('apps',{'filter[bundleId]'=>'com.workset.mobile'}).fetch('data').first
abort 'WorkSet app not found in App Store Connect' unless app
40.times do
  response=get('builds',{'filter[app]'=>app.fetch('id'),'filter[version]'=>build_number,'include'=>'preReleaseVersion,buildBetaDetail','limit'=>'100'})
  included=response.fetch('included',[])
  build=response.fetch('data').find do |item|
    relation=item.dig('relationships','preReleaseVersion','data','id')
    included.any?{|row|row['type']=='preReleaseVersions'&&row['id']==relation&&row.dig('attributes','version')==version&&row.dig('attributes','platform')=='IOS'}
  end
  if build
    processing=build.dig('attributes','processingState')
    detail_id=build.dig('relationships','buildBetaDetail','data','id')
    detail=included.find{|row|row['type']=='buildBetaDetails'&&row['id']==detail_id}
    internal=detail&.dig('attributes','internalBuildState')
    puts "TestFlight #{version} (#{build_number}): processing=#{processing}, internal=#{internal||'unknown'}"
    if processing=='VALID'&&internal=='IN_BETA_TESTING'
      puts "Confirmed TestFlight internal beta availability for #{version} (#{build_number})."
      exit 0
    end
    abort "Apple requires attention: #{processing}/#{internal}" if %w[FAILED INVALID].include?(processing)||%w[PROCESSING_EXCEPTION MISSING_EXPORT_COMPLIANCE EXPIRED].include?(internal)
  else
    puts "Waiting for Apple to index #{version} (#{build_number})."
  end
  sleep 30
end
abort 'IPA uploaded, but exact build is not yet confirmed available to internal TestFlight testers. Check App Store Connect processing, compliance and existing group assignment.'
