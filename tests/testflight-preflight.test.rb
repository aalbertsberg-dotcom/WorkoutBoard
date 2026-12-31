# Exercise the actual read-only Apple checker with synthetic API responses.
# No real network request, App Store Connect credentials, or tester mutation.
require 'json'
require 'open3'
require 'rbconfig'

script=File.expand_path('../scripts/verify-testflight-availability.rb',__dir__)
mock=<<~'RUBY'
  require 'openssl'
  require 'net/http'
  require 'json'
  ENV['APPSTORE_API_KEY_ID']='synthetic-key'
  ENV['APPSTORE_ISSUER_ID']='synthetic-issuer'
  ENV['APPSTORE_API_PRIVATE_KEY']=OpenSSL::PKey::EC.generate('prime256v1').to_pem
  class FakeApple
    def request(req)
      raise 'Unexpected non-read request' unless req.method=='GET'
      body=case req.path.split('?').first
      when '/v1/apps'
        {'data'=>[{'id'=>'workset-fixture'}]}
      when '/v1/builds'
        JSON.parse(ENV.fetch('MOCK_BUILD_RESPONSE'))
      else
        raise 'Unexpected Apple endpoint'
      end
      response=Net::HTTPOK.new('1.1','200','OK')
      response.instance_variable_set(:@read,true)
      response.body=JSON.generate(body)
      response
    end
  end
  class << Net::HTTP
    def start(*args,**kwargs)
      yield FakeApple.new
    end
  end
  load ARGV.shift
RUBY

def response(version,processing,internal,external)
  {
    'data'=>[{'id'=>'build','attributes'=>{'processingState'=>processing},'relationships'=>{
      'preReleaseVersion'=>{'data'=>{'id'=>'release'}},
      'buildBetaDetail'=>{'data'=>{'id'=>'detail'}}
    }}],
    'included'=>[
      {'id'=>'release','type'=>'preReleaseVersions','attributes'=>{'version'=>version,'platform'=>'IOS'}},
      {'id'=>'detail','type'=>'buildBetaDetails','attributes'=>{'internalBuildState'=>internal,'externalBuildState'=>external}}
    ]
  }
end

def check(script,mock,name,body,args,expected)
  out,err,status=Open3.capture3({'MOCK_BUILD_RESPONSE'=>JSON.generate(body)},RbConfig.ruby,'-e',mock,'--',script,*args)
  raise "#{name}: expected success=#{expected}, got #{status.exitstatus}\n#{out}\n#{err}" unless status.success? == expected
  puts "PASS #{name}"
end

args=['--previous-build','2.16.27','8']
check(script,mock,'observed valid ready/internal active/external combination',response('2.16.27','VALID','READY_FOR_BETA_TESTING','IN_BETA_TESTING'),args,true)
check(script,mock,'previous in-testing state remains accepted',response('2.16.27','VALID','IN_BETA_TESTING','IN_BETA_TESTING'),args,true)
%w[PROCESSING PROCESSING_EXCEPTION MISSING_EXPORT_COMPLIANCE EXPIRED IN_EXPORT_COMPLIANCE_REVIEW].each do |state|
  check(script,mock,"reject internal #{state}",response('2.16.27','VALID',state,'IN_BETA_TESTING'),args,false)
end
check(script,mock,'reject unknown internal',response('2.16.27','VALID',nil,'IN_BETA_TESTING'),args,false)
check(script,mock,'reject invalid processing',response('2.16.27','INVALID','READY_FOR_BETA_TESTING','IN_BETA_TESTING'),args,false)
check(script,mock,'reject pending external review',response('2.16.27','VALID','READY_FOR_BETA_TESTING','IN_BETA_REVIEW'),args,false)
check(script,mock,'reject missing previous build',{'data'=>[]},args,false)
check(script,mock,'reject existing exact candidate',response('2.16.44','VALID','READY_FOR_BETA_TESTING','IN_BETA_TESTING'),['--candidate-free','2.16.44','9'],false)
check(script,mock,'accept unused exact candidate',{'data'=>[]},['--candidate-free','2.16.44','9'],true)
